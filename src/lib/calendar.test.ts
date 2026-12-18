import { describe, expect, it } from "vitest";
import { EVENTS, KIND_NOTES, KIND_ORDER, SCHEDULE_ENDS, groupByMonth, upcomingEvents } from "./calendar";
import { IN_HOLIDAYS, US_EARLY_CLOSES, US_HOLIDAYS } from "./market/holidays";

const weekday = (ymd: string) => new Date(`${ymd}T12:00:00Z`).getUTCDay();

describe("calendar data", () => {
  it("has unique ids, valid dates, and is sorted soonest first", () => {
    const ids = new Set<string>();
    let prev = "";
    for (const e of EVENTS) {
      expect(ids.has(e.id)).toBe(false);
      ids.add(e.id);
      expect(e.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(Number.isNaN(Date.parse(e.date))).toBe(false);
      expect(e.date >= prev).toBe(true);
      prev = e.date;
      expect(e.source.url).toMatch(/^https:\/\//);
    }
  });
  it("every scheduled release falls on a weekday", () => {
    for (const e of EVENTS) {
      expect(weekday(e.date), `${e.date} ${e.title}`).toBeGreaterThanOrEqual(1);
      expect(weekday(e.date), `${e.date} ${e.title}`).toBeLessThanOrEqual(5);
    }
  });
  it("matches the publishers' schedules: 12 CPI, 12 jobs reports, 8 FOMC meetings, 1 RBI decision", () => {
    const n = (kind: string, region?: string) => EVENTS.filter((e) => e.kind === kind && (!region || e.region === region)).length;
    expect(EVENTS.filter((e) => e.id.startsWith("us-cpi-")).length).toBe(12);
    expect(EVENTS.filter((e) => e.id.startsWith("us-jobs-")).length).toBe(12);
    expect(EVENTS.filter((e) => e.id.startsWith("us-fomc-")).length).toBe(8);
    expect(n("central_bank", "IN")).toBe(1);
  });
  it("labels the data month correctly (release about two weeks after the month it covers)", () => {
    const cpi = EVENTS.find((e) => e.id === "us-cpi-2027-01-13")!;
    expect(cpi.title).toBe("US consumer prices (CPI), December 2026");
    expect(cpi.time).toBe("08:30");
    expect(cpi.zone).toBe("ET");
    expect(EVENTS.find((e) => e.id === "us-jobs-2027-12-03")!.title).toBe("US jobs report, November 2027");
  });
  it("puts the FOMC event on the last day of the meeting and flags projections and the strategy meeting", () => {
    const march = EVENTS.find((e) => e.id === "us-fomc-2027-03-17")!;
    expect(march.note).toContain("16 Mar to 17 Mar");
    expect(march.note).toContain("economic projections");
    expect(EVENTS.find((e) => e.id === "us-fomc-2027-01-27")!.note).not.toContain("projections");
    expect(EVENTS.find((e) => e.id === "us-fomc-2027-10-27")!.title).toContain("strategy meeting");
  });
  it("includes every market holiday and early close from the holiday lists", () => {
    const hol = EVENTS.filter((e) => e.kind === "holiday");
    expect(hol.length).toBe(IN_HOLIDAYS.length + US_HOLIDAYS.length + US_EARLY_CLOSES.length);
    expect(hol.find((e) => e.id === "us-early-2026-12-24")?.time).toBe("13:00");
  });
  it("has a note for every kind and the schedule ends where the publishers' schedules do", () => {
    for (const k of KIND_ORDER) expect(KIND_NOTES[k].length).toBeGreaterThan(20);
    expect(SCHEDULE_ENDS).toBe("2027-12-10");
  });
});

describe("calendar queries", () => {
  it("returns only events on or after the date, optionally filtered", () => {
    const all = upcomingEvents("2027-02-01");
    expect(all.every((e) => e.date >= "2027-02-01")).toBe(true);
    expect(all[0].date).toBe("2027-02-05");
    expect(upcomingEvents("2027-02-01", { region: "IN" }).every((e) => e.region === "IN")).toBe(true);
    expect(upcomingEvents("2027-01-01", { kind: "inflation" }, 3).map((e) => e.date)).toEqual(["2027-01-13", "2027-02-11", "2027-03-10"]);
    expect(upcomingEvents("2030-01-01")).toEqual([]);
  });
  it("includes an event on the very day asked for", () => {
    expect(upcomingEvents("2027-01-13", { kind: "inflation" })[0].date).toBe("2027-01-13");
  });
  it("groups by month in order", () => {
    const groups = groupByMonth(upcomingEvents("2027-01-01", { kind: "jobs" }));
    expect(groups.length).toBe(12);
    expect(groups[0].label).toBe("January 2027");
    expect(groups[0].events.length).toBe(1);
    expect(groupByMonth([])).toEqual([]);
  });
});
