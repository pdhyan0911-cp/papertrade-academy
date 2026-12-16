import { describe, expect, it } from "vitest";
import type { Candle } from "../market/types";
import { ALL_PATTERN_IDS, averageRange, detectAt, detectPatterns, trendBefore } from "./candles";
import { PATTERNS, PATTERN_BY_ID, patternFromSlug, patternSlug } from "./patterns";

function randomCandles(count: number, seed = 11): Candle[] {
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const out: Candle[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    const open = price;
    const close = Math.max(1, open * (1 + (rnd() - 0.5) * 0.05));
    out.push({
      time: 1_700_000_000 + i * 86_400,
      open,
      close,
      high: Math.max(open, close) * (1 + rnd() * 0.012),
      low: Math.min(open, close) * (1 - rnd() * 0.012),
      volume: 1000,
    });
    price = close;
  }
  return out;
}

describe("pattern library", () => {
  it("has a definition for every detectable pattern and vice versa", () => {
    expect(PATTERNS.map((p) => p.id).sort()).toEqual([...ALL_PATTERN_IDS].sort());
    expect(PATTERNS.length).toBe(24);
  });

  it.each(PATTERNS.map((p) => [p.id, p] as const))("%s: its own drawn example is detected as that pattern", (_id, def) => {
    const hits = detectAt(def.example, def.exampleAt).map((h) => h.id);
    expect(hits, `${def.id} found: ${hits.join(", ") || "nothing"}`).toContain(def.id);
  });

  it.each(PATTERNS.map((p) => [p.id, p] as const))("%s: example is not also read as a conflicting pattern", (_id, def) => {
    const hits = detectAt(def.example, def.exampleAt).filter((h) => h.id !== def.id);
    // A second hit is allowed only when it agrees on direction, or one of the two is neutral.
    for (const h of hits) {
      expect(h.bias === def.bias || h.bias === "neutral" || def.bias === "neutral", `${def.id} also gave ${h.id}`).toBe(true);
    }
  });

  it.each(PATTERNS.map((p) => [p.id, p] as const))("%s: the lead-in trend does not already contain the taught pattern", (_id, def) => {
    // The lead-in is a plain staircase, which may read as soldiers/crows, but never as the pattern being taught.
    for (let i = 0; i < 6; i++) expect(detectAt(def.example, i).map((h) => h.id)).not.toContain(def.id);
  });

  it("has complete teaching text for each pattern", () => {
    for (const p of PATTERNS) {
      expect(p.summary.length).toBeGreaterThan(20);
      expect(p.anatomy.length).toBeGreaterThanOrEqual(2);
      expect(p.psychology.length).toBeGreaterThan(40);
      expect(p.confirm.length).toBeGreaterThan(20);
      expect(p.trap.length).toBeGreaterThan(20);
      expect(p.example.length).toBe(p.exampleAt + 1);
      expect(p.example.length).toBeGreaterThanOrEqual(7);
    }
  });

  it("converts between ids and url slugs", () => {
    expect(patternSlug("bullish_engulfing")).toBe("bullish-engulfing");
    expect(patternFromSlug("bullish-engulfing")?.id).toBe("bullish_engulfing");
    expect(patternFromSlug("nope")).toBeUndefined();
    expect(PATTERN_BY_ID.hammer.name).toBe("Hammer");
  });
});

describe("pattern rules", () => {
  const down = PATTERN_BY_ID.hammer.example.slice(0, 6);
  const up = PATTERN_BY_ID.hanging_man.example.slice(0, 6);
  const candle = (o: number, h: number, l: number, c: number, i: number): Candle => ({ time: i, open: o, high: h, low: l, close: c, volume: 1 });

  it("reads trend from the move into the pattern", () => {
    expect(trendBefore(PATTERN_BY_ID.hammer.example, 6)).toBe("down");
    expect(trendBefore(PATTERN_BY_ID.hanging_man.example, 6)).toBe("up");
    expect(trendBefore(randomCandles(3), 2)).toBe("none");
  });

  it("the same shape is a hammer after a fall and a hanging man after a rise", () => {
    const shape = (i: number) => candle(98.5, 100.2, 90.8, 100, i);
    const afterFall = detectAt([...down, shape(6)], 6).map((h) => h.id);
    const afterRise = detectAt([...up, shape(6)], 6).map((h) => h.id);
    expect(afterFall).toContain("hammer");
    expect(afterFall).not.toContain("hanging_man");
    expect(afterRise).toContain("hanging_man");
    expect(afterRise).not.toContain("hammer");
  });

  it("a lower wick under twice the body is not a hammer", () => {
    const stubby = candle(98, 100.1, 95.6, 100, 6); // body 2, lower wick 2.4
    expect(detectAt([...down, stubby], 6).map((h) => h.id)).not.toContain("hammer");
    const long = candle(98, 100.1, 92.5, 100, 6); // lower wick 5.5, more than twice the body
    expect(detectAt([...down, long], 6).map((h) => h.id)).toContain("hammer");
  });

  it("a hammer shape in a sideways market is neither", () => {
    const flat = Array.from({ length: 6 }, (_, i) => candle(100, 101, 99, 100.2, i));
    const ids = detectAt([...flat, candle(98.5, 100.2, 90.8, 100, 6)], 6).map((h) => h.id);
    expect(ids).not.toContain("hammer");
    expect(ids).not.toContain("hanging_man");
  });

  it("an engulfing shape without the prior downtrend is not a bullish engulfing", () => {
    const flat = Array.from({ length: 6 }, (_, i) => candle(100, 101, 99, 100.2, i));
    const ids = detectAt([...flat, candle(100, 100.5, 94.5, 95, 6), candle(94, 102.5, 93.5, 102, 7)], 7).map((h) => h.id);
    expect(ids).not.toContain("bullish_engulfing");
  });

  it("engulfing needs the second body to be larger and to cover the first", () => {
    const base = [...down, candle(100, 100.5, 94.5, 95, 6)];
    expect(detectAt([...base, candle(94, 102.5, 93.5, 102, 7)], 7).map((h) => h.id)).toContain("bullish_engulfing");
    expect(detectAt([...base, candle(95.5, 99, 95, 98, 7)], 7).map((h) => h.id)).not.toContain("bullish_engulfing"); // inside, not engulfing
    expect(detectAt([...base, candle(94, 99.5, 93.5, 99.8, 7)], 7).map((h) => h.id)).not.toContain("bullish_engulfing"); // closes below the prior open
  });

  it("a candle far smaller than its neighbours is not reported as a doji or star", () => {
    const tiny = candle(100, 100.3, 99.8, 100.05, 6);
    // It sits inside the previous candle, so inside_bar is correct; no doji, hammer or star should fire.
    expect(detectAt([...down, tiny], 6).map((h) => h.id).filter((id) => id !== "inside_bar")).toEqual([]);
  });

  it("doji family is mutually exclusive", () => {
    const ids = (c: Candle) => detectAt([...down, c], 6).map((h) => h.id).filter((x) => x.includes("doji"));
    expect(ids(candle(100, 100.4, 94, 100.2, 6))).toEqual(["dragonfly_doji"]);
    expect(ids(candle(100, 106, 99.6, 99.8, 6))).toEqual(["gravestone_doji"]);
    expect(ids(candle(100, 104, 96, 100.3, 6))).toEqual(["long_legged_doji"]);
    expect(ids(candle(100, 101.8, 95.8, 100.3, 6))).toEqual(["doji"]);
  });

  it("three white soldiers must keep making higher closes", () => {
    const a = candle(100, 106.3, 99.8, 106, 6);
    const b = candle(104, 111, 103.8, 110.5, 7);
    const stalled = candle(109, 111.5, 108.8, 110, 8); // closes below the previous close
    expect(detectAt([...down, a, b, stalled], 8).map((h) => h.id)).not.toContain("three_white_soldiers");
  });

  it("ignores broken candles instead of crashing", () => {
    const bad: Candle[] = [...down, { time: 6, open: Number.NaN, high: 1, low: 0, close: 1, volume: 1 }];
    expect(() => detectPatterns(bad)).not.toThrow();
    expect(detectAt(bad, 6)).toEqual([]);
    expect(detectAt([], 0)).toEqual([]);
    expect(detectAt(down, 99)).toEqual([]);
    const flatLine = Array.from({ length: 12 }, (_, i) => candle(100, 100, 100, 100, i));
    expect(detectPatterns(flatLine)).toEqual([]);
  });

  it("average range uses only earlier candles", () => {
    const c = [candle(1, 3, 1, 2, 0), candle(1, 5, 1, 2, 1), candle(1, 100, 1, 2, 2)];
    expect(averageRange(c, 2)).toBe(3); // (2 + 4) / 2, ignoring the current huge candle
    expect(averageRange(c, 0)).toBe(2); // first candle falls back to its own range
  });
});

describe("detectPatterns on a series", () => {
  it("never looks ahead: a prefix gives identical hits", () => {
    const all = randomCandles(400);
    const full = detectPatterns(all);
    const part = detectPatterns(all.slice(0, 250));
    expect(full.filter((h) => h.index < 250)).toEqual(part);
  });

  it("returns valid, ordered hits with no duplicates", () => {
    const hits = detectPatterns(randomCandles(500, 5));
    expect(hits.length).toBeGreaterThan(10);
    const seen = new Set<string>();
    let last = -1;
    for (const h of hits) {
      expect(h.index).toBeGreaterThanOrEqual(last);
      last = h.index;
      expect(h.index - (h.span - 1)).toBeGreaterThanOrEqual(0);
      const key = `${h.index}:${h.id}`;
      expect(seen.has(key)).toBe(false);
      seen.add(key);
    }
  });

  it("finds the drawn example when it is buried inside random data", () => {
    for (const id of ["hammer", "bullish_engulfing", "morning_star", "three_black_crows"] as const) {
      const def = PATTERN_BY_ID[id];
      const noise = randomCandles(60, 3);
      const shift = noise[noise.length - 1].close - def.example[0].open;
      const embedded = def.example.map((c, i) => ({
        time: noise[noise.length - 1].time + (i + 1) * 86_400,
        open: c.open + shift,
        high: c.high + shift,
        low: c.low + shift,
        close: c.close + shift,
        volume: 1000,
      }));
      const hits = detectPatterns([...noise, ...embedded]).filter((h) => h.index === noise.length + def.exampleAt);
      expect(hits.map((h) => h.id), id).toContain(id);
    }
  });
});
