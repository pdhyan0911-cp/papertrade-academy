import { localParts, marketStatusForExchange } from "./hours";

/**
 * The four trading centres that forex traders talk about. Forex has no official sessions and the
 * interbank market runs around the clock from Sunday evening to Friday evening (New York time),
 * so these are working hours by convention, in each city's own clock. Daylight saving moves them
 * against UTC, which is why they are computed from the city's time zone and not hard-coded in UTC.
 */
export type FxSessionId = "sydney" | "tokyo" | "london" | "newyork";

interface Def {
  id: FxSessionId;
  zone: string;
  /** Local opening and closing hour (24-hour clock). */
  open: number;
  close: number;
}

export const FX_SESSION_DEFS: readonly Def[] = [
  { id: "sydney", zone: "Australia/Sydney", open: 8, close: 17 },
  { id: "tokyo", zone: "Asia/Tokyo", open: 9, close: 18 },
  { id: "london", zone: "Europe/London", open: 8, close: 17 },
  { id: "newyork", zone: "America/New_York", open: 8, close: 17 },
];

export interface FxSessionState {
  id: FxSessionId;
  zone: string;
  open: boolean;
  /** Local time in the city, HH:MM. */
  localTime: string;
  /** Local opening and closing hours, HH:MM, for display. */
  hours: { open: string; close: string };
  /** Minutes until this session next opens (when closed) or closes (when open). */
  changesInMin: number;
  /** Where the session sits in a 24-hour UTC day today: [startMin, endMin) with endMin up to 2880 when it wraps past midnight. */
  bandUtc: { start: number; end: number };
}

export interface FxSessionsSnapshot {
  /** Whether the forex market itself is open (Sunday 17:00 to Friday 17:00 New York time). */
  marketOpen: boolean;
  sessions: FxSessionState[];
  /** Ids of the sessions open together right now, when more than one is. */
  overlap: FxSessionId[];
}

const hh = (h: number) => `${String(h).padStart(2, "0")}:00`;
const MINUTE = 60_000;

function sessionOpenAt(def: Def, ms: number): boolean {
  const d = new Date(ms);
  if (!marketStatusForExchange("FX", d).open) return false;
  const p = localParts(d, def.zone);
  if (p.weekday === 0 || p.weekday === 6) return false;
  return p.minutes >= def.open * 60 && p.minutes < def.close * 60;
}

/** Minutes from `nowMs` until `isOpen` next differs from its current value. */
function minutesToChange(isOpen: (ms: number) => boolean, nowMs: number): number {
  const start = Math.floor(nowMs / MINUTE) * MINUTE;
  const now = isOpen(start);
  const COARSE = 15;
  const LIMIT = 9 * 24 * 60; // longer than the longest closure (a weekend plus a holiday)
  for (let m = COARSE; m <= LIMIT; m += COARSE) {
    if (isOpen(start + m * MINUTE) !== now) {
      for (let k = m - COARSE + 1; k <= m; k++) if (isOpen(start + k * MINUTE) !== now) return k;
    }
  }
  return LIMIT;
}

/** Offset of a time zone from UTC, in minutes, at the given moment. */
function offsetMinutes(zone: string, date: Date): number {
  const p = localParts(date, zone);
  const [y, mo, d] = p.date.split("-").map(Number);
  const local = Date.UTC(y, mo - 1, d, 0, p.minutes);
  return Math.round((local - Math.floor(date.getTime() / MINUTE) * MINUTE) / MINUTE);
}

export function fxSessions(now: Date = new Date()): FxSessionsSnapshot {
  const ms = now.getTime();
  const sessions = FX_SESSION_DEFS.map((def): FxSessionState => {
    const p = localParts(now, def.zone);
    const off = offsetMinutes(def.zone, now);
    const start = (((def.open * 60 - off) % 1440) + 1440) % 1440;
    return {
      id: def.id,
      zone: def.zone,
      open: sessionOpenAt(def, ms),
      localTime: `${String(Math.floor(p.minutes / 60)).padStart(2, "0")}:${String(p.minutes % 60).padStart(2, "0")}`,
      hours: { open: hh(def.open), close: hh(def.close) },
      changesInMin: minutesToChange((t) => sessionOpenAt(def, t), ms),
      bandUtc: { start, end: start + (def.close - def.open) * 60 },
    };
  });
  const openIds = sessions.filter((s) => s.open).map((s) => s.id);
  return {
    marketOpen: marketStatusForExchange("FX", now).open,
    sessions,
    overlap: openIds.length > 1 ? openIds : [],
  };
}
