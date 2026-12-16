import { describe, expect, it } from "vitest";
import type { Candle } from "@/lib/market/types";
import {
  DEFAULT_LAYOUT,
  axisTimeZone,
  heikinAshi,
  parseLayout,
} from "./model";
import {
  distanceToRect,
  distanceToSegment,
  fibLevels,
  fibPrice,
  formatDuration,
  indexToTime,
  magnetPrice,
  measure,
  rayEnd,
  rectOf,
  timeToIndex,
} from "./geometry";

const c = (time: number, open: number, high: number, low: number, close: number): Candle => ({ time, open, high, low, close, volume: 10 });

describe("heikinAshi", () => {
  it("matches a hand-worked example", () => {
    const ha = heikinAshi([c(0, 10, 12, 9, 11), c(60, 11, 14, 10, 13)]);
    expect(ha[0].close).toBeCloseTo((10 + 12 + 9 + 11) / 4, 10); // 10.5
    expect(ha[0].open).toBeCloseTo(10.5, 10); // (10 + 11) / 2
    expect(ha[0].high).toBe(12);
    expect(ha[0].low).toBe(9);
    expect(ha[1].open).toBeCloseTo((10.5 + 10.5) / 2, 10);
    expect(ha[1].close).toBeCloseTo((11 + 14 + 10 + 13) / 4, 10); // 12
    expect(ha[1].high).toBe(14);
    expect(ha[1].low).toBe(10);
  });
  it("keeps time and volume and never puts open or close outside the range", () => {
    const src = Array.from({ length: 50 }, (_, i) => c(i * 60, 100 + i, 105 + i, 95 + i, 100 + i * 1.1));
    const ha = heikinAshi(src);
    expect(ha.map((x) => x.time)).toEqual(src.map((x) => x.time));
    for (const x of ha) {
      expect(x.high).toBeGreaterThanOrEqual(Math.max(x.open, x.close));
      expect(x.low).toBeLessThanOrEqual(Math.min(x.open, x.close));
    }
    expect(heikinAshi([])).toEqual([]);
  });
});

describe("geometry", () => {
  it("distance to a segment, including past its ends", () => {
    expect(distanceToSegment({ x: 5, y: 3 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(3);
    expect(distanceToSegment({ x: 13, y: 4 }, { x: 0, y: 0 }, { x: 10, y: 0 })).toBe(5);
    expect(distanceToSegment({ x: 3, y: 4 }, { x: 0, y: 0 }, { x: 0, y: 0 })).toBe(5);
  });

  it("a ray leaves the box on the correct edge", () => {
    expect(rayEnd({ x: 0, y: 0 }, { x: 10, y: 10 }, 100, 50)).toEqual({ x: 50, y: 50 });
    expect(rayEnd({ x: 10, y: 10 }, { x: 20, y: 10 }, 100, 50)).toEqual({ x: 100, y: 10 });
    expect(rayEnd({ x: 50, y: 40 }, { x: 40, y: 40 }, 100, 50)).toEqual({ x: 0, y: 40 });
    expect(rayEnd({ x: 5, y: 5 }, { x: 5, y: 5 }, 100, 50)).toEqual({ x: 5, y: 5 });
  });

  it("fibonacci: 0 is the end of the move and 1 is where it began", () => {
    expect(fibPrice(100, 200, 0)).toBe(200);
    expect(fibPrice(100, 200, 1)).toBe(100);
    expect(fibPrice(100, 200, 0.5)).toBe(150);
    expect(fibPrice(200, 100, 0.5)).toBe(150);
    expect(fibPrice(100, 200, 0.618)).toBeCloseTo(138.2, 10);
    expect(fibLevels(100, 200).map((l) => l.level)).toEqual([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]);
  });

  it("measure reports change, percent and bars", () => {
    const m = measure({ t: 0, p: 100 }, { t: 3600 * 5, p: 110 }, 3600);
    expect(m.priceChange).toBe(10);
    expect(m.percent).toBeCloseTo(10, 10);
    expect(m.bars).toBe(5);
    expect(measure({ t: 0, p: 0 }, { t: 1, p: 5 }, 1).percent).toBeNull();
    expect(measure({ t: 0, p: 100 }, { t: 60, p: 90 }, 60).percent).toBeCloseTo(-10, 10);
  });

  it("formats durations", () => {
    expect(formatDuration(300)).toBe("5m");
    expect(formatDuration(7200)).toBe("2h");
    expect(formatDuration(-86400 * 3)).toBe("-3d");
  });

  it("rectangle outline and fill hit tests", () => {
    const r = rectOf({ x: 10, y: 10 }, { x: 0, y: 0 });
    expect(r).toEqual({ left: 0, top: 0, right: 10, bottom: 10 });
    expect(distanceToRect({ x: 5, y: 0 }, r)).toBe(0);
    expect(distanceToRect({ x: 5, y: 5 }, r)).toBe(5);
    expect(distanceToRect({ x: 5, y: 5 }, r, true)).toBe(0);
    expect(distanceToRect({ x: 14, y: 5 }, r)).toBe(4);
  });

  it("converts between times and bar indexes, inside and beyond the data", () => {
    const times = [1000, 1060, 1120, 1180];
    expect(indexToTime(times, 2, 60)).toBe(1120);
    expect(indexToTime(times, 1.5, 60)).toBe(1090);
    expect(indexToTime(times, 5, 60)).toBe(1180 + 2 * 60);
    expect(indexToTime(times, -2, 60)).toBe(1000 - 120);
    expect(timeToIndex(times, 1090, 60)).toBeCloseTo(1.5, 10);
    expect(timeToIndex(times, 1300, 60)).toBeCloseTo(5, 10);
    expect(timeToIndex(times, 880, 60)).toBeCloseTo(-2, 10);
    for (const idx of [-3.25, 0, 0.4, 2.9, 3, 7.5]) {
      expect(timeToIndex(times, indexToTime(times, idx, 60), 60)).toBeCloseTo(idx, 9);
    }
    expect(indexToTime([], 3, 60)).toBe(0);
  });

  it("magnet snaps to the nearest OHLC price only when close enough", () => {
    const bar = { open: 100, high: 110, low: 90, close: 105 };
    const toY = (p: number) => 1000 - p * 5; // 5 pixels per price unit
    expect(magnetPrice(bar, 104, toY)).toBe(105); // 5px away
    expect(magnetPrice(bar, 109, toY)).toBe(110);
    expect(magnetPrice(bar, 97, toY, 14)).toBe(97); // 7 away from 90/100: 35px
    expect(magnetPrice(bar, 50, toY)).toBe(50);
  });
});

describe("saved layout", () => {
  it("round-trips a valid layout", () => {
    const layout = {
      ...DEFAULT_LAYOUT,
      chartType: "heikin" as const,
      indicators: [{ uid: "i1", id: "rsi", params: { length: 14 }, slot: 0, visible: true }],
      drawings: { "NSE:TCS": [{ id: "d1", kind: "trend" as const, points: [{ t: 1, p: 2 }, { t: 3, p: 4 }], color: "#257de0" }] },
    };
    expect(parseLayout(JSON.stringify(layout))).toEqual(layout);
  });

  it("falls back to the default for missing, broken or tampered data", () => {
    expect(parseLayout(null)).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout("{not json")).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout("[]")).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout(JSON.stringify({ ...DEFAULT_LAYOUT, chartType: "pie" }))).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout(JSON.stringify({ ...DEFAULT_LAYOUT, indicators: [{ uid: "x", id: "no-such", params: {}, slot: 0, visible: true }] }))).toEqual(DEFAULT_LAYOUT);
    // A drawing with the wrong number of points is rejected rather than crashing the renderer.
    const bad = { ...DEFAULT_LAYOUT, drawings: { A: [{ id: "d", kind: "trend", points: [{ t: 1, p: 1 }], color: "#112233" }] } };
    expect(parseLayout(JSON.stringify(bad))).toEqual(DEFAULT_LAYOUT);
    // Colours must be plain hex so a saved layout can never inject CSS.
    const css = { ...DEFAULT_LAYOUT, drawings: { A: [{ id: "d", kind: "hline", points: [{ t: 1, p: 1 }], color: "red;background:url(x)" }] } };
    expect(parseLayout(JSON.stringify(css))).toEqual(DEFAULT_LAYOUT);
    expect(parseLayout("x".repeat(500_000))).toEqual(DEFAULT_LAYOUT);
  });

  it("a layout saved before the Patterns toggle existed still loads, with patterns off", () => {
    const { showPatterns: _omit, ...old } = DEFAULT_LAYOUT;
    void _omit;
    const loaded = parseLayout(JSON.stringify({ ...old, chartType: "line" }));
    expect(loaded.chartType).toBe("line");
    expect(loaded.showPatterns).toBe(false);
    expect(parseLayout(JSON.stringify({ ...DEFAULT_LAYOUT, showPatterns: true })).showPatterns).toBe(true);
  });

  it("default layout objects are independent copies", () => {
    const a = parseLayout(null);
    a.indicators.push({ uid: "x", id: "rsi", params: {}, slot: 0, visible: true });
    expect(parseLayout(null).indicators).toEqual([]);
  });
});

describe("axisTimeZone", () => {
  const month = (tz: string, unix: number) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, month: "short" }).format(new Date(unix * 1000));
  const sept1 = Date.UTC(2026, 8, 1) / 1000; // a daily bar stamped 00:00 UTC

  it("reads daily and weekly bars in UTC so the date is not pushed back a day", () => {
    expect(axisTimeZone(86400, "America/New_York")).toBe("UTC");
    expect(axisTimeZone(604800, "America/New_York")).toBe("UTC");
    expect(month(axisTimeZone(86400, "America/New_York"), sept1)).toBe("Sept");
    // the bug this guards against: New York reads that same bar as 31 August
    expect(month("America/New_York", sept1)).toBe("Aug");
  });

  it("keeps the exchange time zone for intraday bars", () => {
    expect(axisTimeZone(900, "America/New_York")).toBe("America/New_York");
    expect(axisTimeZone(3600, "Asia/Kolkata")).toBe("Asia/Kolkata");
  });
});
