import { describe, expect, it } from "vitest";
import { COVERED_YEARS, IN_HOLIDAYS, US_EARLY_CLOSES, US_HOLIDAYS, earlyCloseName, holidayName, isCovered, upcomingHolidays } from "./holidays";
import { marketStatusForExchange, minutesToClose } from "./hours";

const weekday = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

describe("holiday lists", () => {
  it("only list weekdays (weekend holidays are closed anyway) and have no duplicates", () => {
    for (const list of [IN_HOLIDAYS, US_HOLIDAYS, US_EARLY_CLOSES]) {
      const seen = new Set<string>();
      for (const h of list) {
        expect(weekday(h.date), `${h.date} ${h.name}`).not.toBe(0);
        expect(weekday(h.date), `${h.date} ${h.name}`).not.toBe(6);
        expect(seen.has(h.date)).toBe(false);
        seen.add(h.date);
      }
    }
  });
  it("matches the published counts: NSE 15 weekday holidays in 2026, NYSE 10 in 2026 and 10 in 2027", () => {
    expect(IN_HOLIDAYS.filter((h) => h.date.startsWith("2026")).length).toBe(15);
    expect(US_HOLIDAYS.filter((h) => h.date.startsWith("2026")).length).toBe(10);
    expect(US_HOLIDAYS.filter((h) => h.date.startsWith("2027")).length).toBe(10);
    expect(US_EARLY_CLOSES.length).toBe(3);
  });
  it("every listed date is inside the covered years", () => {
    for (const h of IN_HOLIDAYS) expect(COVERED_YEARS.IN).toContain(Number(h.date.slice(0, 4)));
    for (const h of [...US_HOLIDAYS, ...US_EARLY_CLOSES]) expect(COVERED_YEARS.US).toContain(Number(h.date.slice(0, 4)));
  });
  it("looks dates up and reports coverage", () => {
    expect(holidayName("IN", "2026-12-25")).toBe("Christmas");
    expect(holidayName("IN", "2026-12-24")).toBeNull();
    expect(earlyCloseName("2026-11-27")).toBe("Day after Thanksgiving");
    expect(isCovered("IN", "2026-06-01")).toBe(true);
    expect(isCovered("IN", "2027-06-01")).toBe(false);
    expect(isCovered("US", "2027-06-01")).toBe(true);
    expect(isCovered("US", "2028-06-01")).toBe(false);
  });
  it("lists upcoming holidays soonest first", () => {
    const next = upcomingHolidays("IN", "2026-10-01", 3).map((h) => h.date);
    expect(next).toEqual(["2026-10-02", "2026-10-20", "2026-11-10"]);
  });
});

describe("hours with holidays", () => {
  it("NSE is closed all day on a listed holiday, and the equity and currency segments agree", () => {
    // Fri 2026-12-25 05:00 UTC = 10:30 IST
    const t = new Date("2026-12-25T05:00:00Z");
    for (const ex of ["NSE", "NSE-CDS", "INDEX-IN"] as const) {
      const s = marketStatusForExchange(ex, t);
      expect(s.open, ex).toBe(false);
      expect(s.state).toBe("holiday");
      expect(s.note).toBe("Christmas");
    }
  });
  it("the day before is a normal session", () => {
    expect(marketStatusForExchange("NSE", new Date("2026-12-24T05:00:00Z")).open).toBe(true);
  });
  it("uses the exchange's own local date, not UTC", () => {
    // 2026-11-23 20:00 UTC is already 2026-11-24 01:30 IST (Guru Nanak holiday), but 9:30 IST on the 24th is 04:00 UTC
    expect(marketStatusForExchange("NSE", new Date("2026-11-24T04:00:00Z")).state).toBe("holiday");
    expect(marketStatusForExchange("NSE", new Date("2026-11-23T04:00:00Z")).open).toBe(true);
  });
  it("US markets are closed on Thanksgiving and on the observed Independence Day", () => {
    // 15:00 UTC = 10:00 ET in both cases
    expect(marketStatusForExchange("NYSE", new Date("2026-11-26T15:00:00Z")).state).toBe("holiday");
    expect(marketStatusForExchange("NASDAQ", new Date("2026-07-03T15:00:00Z")).note).toBe("Independence Day (observed)");
    expect(marketStatusForExchange("NASDAQ", new Date("2026-07-02T15:00:00Z")).open).toBe(true);
  });
  it("US early close at 1 pm ET on the day after Thanksgiving, and the close time moves with it", () => {
    // Fri 2026-11-27, 17:59 UTC = 12:59 ET (EST); 18:00 UTC = 13:00 ET
    const before = marketStatusForExchange("NYSE", new Date("2026-11-27T17:59:00Z"));
    expect(before.open).toBe(true);
    expect(before.note).toContain("early close");
    expect(marketStatusForExchange("NYSE", new Date("2026-11-27T18:00:00Z")).open).toBe(false);
    expect(minutesToClose("NYSE", new Date("2026-11-27T17:30:00Z"))).toBe(30);
    // a normal day still closes at 16:00 ET
    expect(minutesToClose("NYSE", new Date("2026-12-09T20:30:00Z"))).toBe(30);
  });
  it("2027 US dates work; 2027 NSE dates are simply not known", () => {
    expect(marketStatusForExchange("NYSE", new Date("2027-03-26T15:00:00Z")).state).toBe("holiday"); // Good Friday
    // 2027-01-26 is Republic Day but NSE has not published 2027, so it reports a normal session
    expect(marketStatusForExchange("NSE", new Date("2027-01-26T05:00:00Z")).open).toBe(true);
  });
  it("crypto and forex ignore exchange holidays", () => {
    expect(marketStatusForExchange("CRYPTO", new Date("2026-12-25T05:00:00Z")).open).toBe(true);
    expect(marketStatusForExchange("FX", new Date("2026-11-26T15:00:00Z")).open).toBe(true);
  });
  it("a closed holiday returns no minutes to close", () => {
    expect(minutesToClose("NSE", new Date("2026-12-25T05:00:00Z"))).toBeNull();
  });
});
