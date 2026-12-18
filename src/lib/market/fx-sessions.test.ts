import { describe, expect, it } from "vitest";
import { fxSessions, type FxSessionId } from "./fx-sessions";

const openIds = (iso: string): FxSessionId[] =>
  fxSessions(new Date(iso))
    .sessions.filter((s) => s.open)
    .map((s) => s.id);
const get = (iso: string, id: FxSessionId) => fxSessions(new Date(iso)).sessions.find((s) => s.id === id)!;

describe("forex sessions", () => {
  // Wednesday 2026-12-09: New York on EST (UTC-5), London on GMT (UTC+0), Tokyo UTC+9, Sydney on AEDT (UTC+11)
  it("New York is still open at 21:00 UTC (16:00 ET), and only Sydney is open by 22:00 UTC", () => {
    expect(openIds("2026-12-09T21:00:00Z")).toEqual(["sydney", "newyork"]);
    expect(openIds("2026-12-09T22:00:00Z")).toEqual(["sydney"]);
  });
  it("Tokyo and Sydney overlap in the Asian morning", () => {
    // 00:30 UTC = 09:30 Tokyo, 11:30 Sydney
    expect(openIds("2026-12-10T00:30:00Z")).toEqual(["sydney", "tokyo"]);
  });
  it("London and New York overlap from 13:00 to 17:00 UTC in December", () => {
    expect(openIds("2026-12-09T12:59:00Z")).toEqual(["london"]);
    expect(openIds("2026-12-09T13:00:00Z")).toEqual(["london", "newyork"]);
    expect(openIds("2026-12-09T16:59:00Z")).toEqual(["london", "newyork"]);
    expect(openIds("2026-12-09T17:00:00Z")).toEqual(["newyork"]);
    expect(fxSessions(new Date("2026-12-09T14:00:00Z")).overlap).toEqual(["london", "newyork"]);
  });
  it("follows daylight saving: in July London opens at 07:00 UTC and New York at 12:00 UTC", () => {
    expect(openIds("2026-07-08T06:59:00Z")).not.toContain("london");
    expect(openIds("2026-07-08T07:00:00Z")).toContain("london");
    expect(openIds("2026-07-08T11:59:00Z")).not.toContain("newyork");
    expect(openIds("2026-07-08T12:00:00Z")).toContain("newyork");
  });
  it("everything is closed at the weekend, and the market flag says why", () => {
    const sat = fxSessions(new Date("2026-12-12T14:00:00Z"));
    expect(sat.marketOpen).toBe(false);
    expect(sat.sessions.every((s) => !s.open)).toBe(true);
    expect(sat.overlap).toEqual([]);
  });
  it("Friday: the New York session and the market both end at 17:00 ET", () => {
    expect(openIds("2026-12-11T21:59:00Z")).toContain("newyork"); // 16:59 ET
    expect(openIds("2026-12-11T22:00:00Z")).toEqual([]); // 17:00 ET
  });
  it("reports local time and minutes until the next change", () => {
    const ny = get("2026-12-09T14:30:00Z", "newyork"); // 09:30 ET, open until 17:00 ET
    expect(ny.localTime).toBe("09:30");
    expect(ny.open).toBe(true);
    expect(ny.changesInMin).toBe(7.5 * 60);
    const tokyo = get("2026-12-09T10:00:00Z", "tokyo"); // 19:00 JST: closed, opens 09:00 JST next day = 15 hours
    expect(tokyo.open).toBe(false);
    expect(tokyo.changesInMin).toBe(14 * 60);
  });
  it("on Friday evening the next Sydney opening is after the weekend", () => {
    // Friday 2026-12-11 22:00 UTC: market just closed. Sydney reopens Monday 08:00 AEDT = Sunday 21:00 UTC,
    // but the market reopens Sunday 22:00 UTC, so the first open minute is Sunday 22:00 UTC.
    const s = get("2026-12-11T22:00:00Z", "sydney");
    expect(s.open).toBe(false);
    expect(s.changesInMin).toBe(48 * 60);
  });
  it("places each session band in the UTC day, wrapping past midnight when needed", () => {
    const sydney = get("2026-12-09T12:00:00Z", "sydney").bandUtc; // 08:00 AEDT = 21:00 UTC, 9 hours long
    expect(sydney).toEqual({ start: 21 * 60, end: 30 * 60 });
    const london = get("2026-12-09T12:00:00Z", "london").bandUtc;
    expect(london).toEqual({ start: 8 * 60, end: 17 * 60 });
    const tokyo = get("2026-12-09T12:00:00Z", "tokyo").bandUtc;
    expect(tokyo).toEqual({ start: 0, end: 9 * 60 });
  });
});
