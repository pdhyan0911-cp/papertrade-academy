import { earlyCloseName, holidayName, type CalendarId } from "./holidays";
import type { Exchange, Instrument, MarketStatus } from "./types";

export interface LocalParts {
  date: string; // local calendar date, YYYY-MM-DD
  weekday: number; // 0 = Sunday
  minutes: number; // minutes since local midnight
  label: string;
}

const WEEKDAYS: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatters = new Map<string, Intl.DateTimeFormat>();

export function localParts(date: Date, timeZone: string): LocalParts {
  let fmt = formatters.get(timeZone);
  if (!fmt) {
    fmt = new Intl.DateTimeFormat("en-US", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      weekday: "short",
      hour: "2-digit",
      minute: "2-digit",
      hourCycle: "h23",
    });
    formatters.set(timeZone, fmt);
  }
  const parts = fmt.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  const hour = Number(get("hour")) % 24;
  const minute = Number(get("minute"));
  return {
    date: `${get("year")}-${get("month")}-${get("day")}`,
    weekday: WEEKDAYS[get("weekday")] ?? 0,
    minutes: hour * 60 + minute,
    label: `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")} ${timeZone === "Asia/Kolkata" ? "IST" : timeZone === "America/New_York" ? "ET" : "UTC"}`,
  };
}

const hm = (h: number, m = 0) => h * 60 + m;

/** US cash session close in minutes after local midnight: 4:00 p.m., or 1:00 p.m. on early-close days. */
const usCloseMinutes = (localDate: string) => (earlyCloseName(localDate) ? hm(13) : hm(16));

function holidayStatus(calendar: CalendarId, p: LocalParts): MarketStatus | null {
  const name = holidayName(calendar, p.date);
  return name ? { open: false, state: "holiday", exchangeTime: p.label, note: name } : null;
}

/**
 * Regular trading hours plus the exchange holidays listed in holidays.ts (NSE 2026, NYSE and Nasdaq
 * 2026 and 2027, with 1:00 p.m. early closes). Years outside that coverage have no holiday data, so
 * a holiday there reports "open" while real prices stay flat. COMEX and FX holiday hours are not modelled.
 */
export function marketStatusForExchange(exchange: Exchange, now: Date = new Date()): MarketStatus {
  switch (exchange) {
    case "CRYPTO":
      return { open: true, state: "open", exchangeTime: "24/7" };

    case "NSE":
    case "INDEX-IN": {
      const p = localParts(now, "Asia/Kolkata");
      if (p.weekday === 0 || p.weekday === 6) return { open: false, state: "weekend", exchangeTime: p.label };
      const hol = holidayStatus("IN", p);
      if (hol) return hol;
      const open = p.minutes >= hm(9, 15) && p.minutes < hm(15, 30);
      return { open, state: open ? "open" : "closed", exchangeTime: p.label };
    }

    case "NSE-FO": {
      // Index and stock futures and options. Since 7 December 2026 they trade until 15:45.
      // The earlier close for index contracts on expiry day is not modelled.
      const p = localParts(now, "Asia/Kolkata");
      if (p.weekday === 0 || p.weekday === 6) return { open: false, state: "weekend", exchangeTime: p.label };
      const hol = holidayStatus("IN", p);
      if (hol) return hol;
      const open = p.minutes >= hm(9, 15) && p.minutes < hm(15, 45);
      return { open, state: open ? "open" : "closed", exchangeTime: p.label };
    }

    case "NSE-CDS": {
      const p = localParts(now, "Asia/Kolkata");
      if (p.weekday === 0 || p.weekday === 6) return { open: false, state: "weekend", exchangeTime: p.label };
      const hol = holidayStatus("IN", p);
      if (hol) return hol;
      const open = p.minutes >= hm(9) && p.minutes < hm(17);
      return { open, state: open ? "open" : "closed", exchangeTime: p.label };
    }

    case "NASDAQ":
    case "NYSE":
    case "INDEX-US": {
      const p = localParts(now, "America/New_York");
      if (p.weekday === 0 || p.weekday === 6) return { open: false, state: "weekend", exchangeTime: p.label };
      const hol = holidayStatus("US", p);
      if (hol) return hol;
      const open = p.minutes >= hm(9, 30) && p.minutes < usCloseMinutes(p.date);
      const early = earlyCloseName(p.date);
      return { open, state: open ? "open" : "closed", exchangeTime: p.label, ...(early ? { note: `${early}: early close at 1:00 pm ET` } : {}) };
    }

    case "FX": {
      // Continuous from Sunday 17:00 ET to Friday 17:00 ET.
      const p = localParts(now, "America/New_York");
      const open =
        (p.weekday >= 1 && p.weekday <= 4) ||
        (p.weekday === 5 && p.minutes < hm(17)) ||
        (p.weekday === 0 && p.minutes >= hm(17));
      return { open, state: open ? "open" : "weekend", exchangeTime: p.label };
    }

    case "COMEX": {
      // Sunday 18:00 ET to Friday 17:00 ET, with a daily break 17:00 to 18:00 ET.
      const p = localParts(now, "America/New_York");
      if (p.weekday === 6) return { open: false, state: "weekend", exchangeTime: p.label };
      if (p.weekday === 5 && p.minutes >= hm(17)) return { open: false, state: "weekend", exchangeTime: p.label };
      if (p.weekday === 0 && p.minutes < hm(18)) return { open: false, state: "weekend", exchangeTime: p.label };
      if (p.minutes >= hm(17) && p.minutes < hm(18)) return { open: false, state: "break", exchangeTime: p.label };
      return { open: true, state: "open", exchangeTime: p.label };
    }
  }
}

export function marketStatus(inst: Instrument, now: Date = new Date()): MarketStatus {
  return marketStatusForExchange(inst.exchange, now);
}

/** Minutes of delay shown to users. Crypto 2 minutes, everything else 15. */
export function delayMinutes(inst: Instrument): number {
  return inst.class === "crypto" ? 2 : 15;
}

/**
 * Minutes until the regular session closes, only for session-based equity exchanges
 * (NSE and US). Returns null when the market is closed or has no daily close.
 */
export function minutesToClose(exchange: Exchange, now: Date = new Date()): number | null {
  const st = marketStatusForExchange(exchange, now);
  if (!st.open) return null;
  if (exchange === "NSE") {
    const p = localParts(now, "Asia/Kolkata");
    return hm(15, 30) - p.minutes;
  }
  if (exchange === "NASDAQ" || exchange === "NYSE") {
    const p = localParts(now, "America/New_York");
    return usCloseMinutes(p.date) - p.minutes;
  }
  return null;
}

/** The exchange's own time zone, used to label chart times the way local traders read them. */
export function exchangeTimeZone(exchange: Exchange): string {
  switch (exchange) {
    case "NSE":
    case "NSE-FO":
    case "NSE-CDS":
    case "INDEX-IN":
      return "Asia/Kolkata";
    case "NASDAQ":
    case "NYSE":
    case "COMEX":
    case "INDEX-US":
      return "America/New_York";
    default:
      return "UTC";
  }
}
