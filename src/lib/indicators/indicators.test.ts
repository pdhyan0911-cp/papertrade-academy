import { describe, expect, it } from "vitest";
import type { Candle } from "../market/types";
import { cumulative, ema, highest, lowest, rma, sma, stdev, sum, wma, type Series } from "./core";
import {
  INDICATORS,
  INDICATOR_BY_ID,
  computeIndicator,
  defaultParams,
  sanitizeParams,
  searchIndicators,
} from "./catalog";

/** Deterministic pseudo-random candles so failures are reproducible. */
function randomCandles(count: number, seed = 7): Candle[] {
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  const out: Candle[] = [];
  let price = 100;
  for (let i = 0; i < count; i++) {
    const open = price;
    const close = Math.max(1, open * (1 + (rnd() - 0.5) * 0.04));
    const high = Math.max(open, close) * (1 + rnd() * 0.01);
    const low = Math.min(open, close) * (1 - rnd() * 0.01);
    out.push({ time: 1_700_000_000 + i * 3600, open, high, low, close, volume: Math.round(1000 + rnd() * 9000) });
    price = close;
  }
  return out;
}

/** Candles from close prices: the high and low sit 1 away from the close. */
function fromCloses(closes: number[], spread = 1, volume = 100): Candle[] {
  return closes.map((close, i) => ({
    time: 1_700_000_000 + i * 86400,
    open: i === 0 ? close : closes[i - 1],
    high: close + spread,
    low: close - spread,
    close,
    volume,
  }));
}

const last = (s: Series) => s[s.length - 1];
const run = (id: string, candles: Candle[], params = {}) => computeIndicator(INDICATOR_BY_ID[id], candles, params);

describe("core averages", () => {
  it("sma", () => {
    expect(sma([1, 2, 3, 4, 5], 3)).toEqual([null, null, 2, 3, 4]);
  });
  it("ema is seeded with the first average, then smoothed", () => {
    const e = ema([1, 2, 3, 4, 5], 3);
    expect(e.slice(0, 2)).toEqual([null, null]);
    expect(e[2]).toBeCloseTo(2, 10);
    expect(e[3]).toBeCloseTo(3, 10);
    expect(e[4]).toBeCloseTo(4, 10);
  });
  it("rma uses Wilder smoothing", () => {
    const r = rma([1, 2, 3, 4, 5], 3);
    expect(r[2]).toBeCloseTo(2, 10);
    expect(r[3]).toBeCloseTo(2 + (4 - 2) / 3, 10);
    expect(r[4]).toBeCloseTo(2 + 2 / 3 + (5 - (2 + 2 / 3)) / 3, 10);
  });
  it("wma weights recent values more", () => {
    expect(wma([1, 2, 3], 3)[2]).toBeCloseTo(14 / 6, 10);
  });
  it("stdev is the population deviation", () => {
    expect(stdev([2, 4, 4, 4, 5, 5, 7, 9], 8)[7]).toBeCloseTo(2, 10);
  });
  it("highest, lowest, sum and cumulative", () => {
    expect(highest([1, 5, 3, 4], 2)).toEqual([null, 5, 5, 4]);
    expect(lowest([1, 5, 3, 4], 2)).toEqual([null, 1, 3, 3]);
    expect(sum([1, 2, 3], 2)).toEqual([null, 3, 5]);
    expect(cumulative([1, 2, 3])).toEqual([1, 3, 6]);
  });
  it("a null inside a window gives null instead of a wrong number", () => {
    expect(sma([null, 1, 2, 3], 2)).toEqual([null, null, 1.5, 2.5]);
  });
});

describe("every indicator", () => {
  const candles = randomCandles(300);

  it("has a unique id, at least one output and sane params", () => {
    const ids = new Set(INDICATORS.map((d) => d.id));
    expect(ids.size).toBe(INDICATORS.length);
    for (const d of INDICATORS) {
      expect(d.outputs.length).toBeGreaterThan(0);
      for (const prm of d.params) {
        expect(prm.default).toBeGreaterThanOrEqual(prm.min);
        expect(prm.default).toBeLessThanOrEqual(prm.max);
      }
    }
  });

  it.each(INDICATORS.map((d) => [d.id, d] as const))("%s: output shape and values are valid", (_id, def) => {
    const res = computeIndicator(def, candles, defaultParams(def));
    for (const o of def.outputs) {
      const s = res[o.key];
      expect(s, `${def.id}.${o.key} missing`).toBeDefined();
      expect(s.length).toBe(candles.length);
      for (const x of s) expect(x === null || Number.isFinite(x)).toBe(true);
    }
    const best = Math.max(...def.outputs.map((o) => res[o.key].filter((x) => x !== null).length));
    expect(best).toBeGreaterThan(100);
  });

  it.each(INDICATORS.map((d) => [d.id, d] as const))("%s: never looks ahead (prefix gives identical values)", (_id, def) => {
    const full = computeIndicator(def, candles, defaultParams(def));
    const part = computeIndicator(def, candles.slice(0, 180), defaultParams(def));
    for (const o of def.outputs) {
      for (let i = 0; i < 180; i++) {
        const a = full[o.key][i];
        const b = part[o.key][i];
        if (a === null || b === null) expect(a).toBe(b);
        else expect(a).toBeCloseTo(b, 9);
      }
    }
  });

  it.each(INDICATORS.map((d) => [d.id, d] as const))("%s: survives tiny and empty input", (_id, def) => {
    expect(() => computeIndicator(def, [], defaultParams(def))).not.toThrow();
    expect(() => computeIndicator(def, randomCandles(1), defaultParams(def))).not.toThrow();
    expect(() => computeIndicator(def, randomCandles(5), defaultParams(def))).not.toThrow();
  });

  it("zero-volume markets (forex) never produce NaN", () => {
    const flat = randomCandles(120).map((c) => ({ ...c, volume: 0 }));
    for (const def of INDICATORS) {
      const res = computeIndicator(def, flat, defaultParams(def));
      for (const o of def.outputs) for (const x of res[o.key]) expect(x === null || Number.isFinite(x)).toBe(true);
    }
  });
});

describe("indicator values", () => {
  it("RSI is 100 when price only rises and 0 when it only falls", () => {
    const up = fromCloses(Array.from({ length: 40 }, (_, i) => 100 + i));
    const down = fromCloses(Array.from({ length: 40 }, (_, i) => 200 - i));
    expect(last(run("rsi", up).rsi)).toBe(100);
    expect(last(run("rsi", down).rsi)).toBe(0);
  });

  it("RSI is 50 when gains and losses are equal", () => {
    const zig = fromCloses(Array.from({ length: 60 }, (_, i) => 100 + (i % 2)));
    expect(last(run("rsi", zig).rsi)!).toBeGreaterThan(45);
    expect(last(run("rsi", zig).rsi)!).toBeLessThan(55);
  });

  it("RSI matches a hand-worked example (Wilder smoothing)", () => {
    // changes +1, -1, +2, +1 -> seed averages at index 3: gain 1, loss 1/3 -> RSI 75.
    // index 4: gain 1, loss 2/9 -> RS 4.5 -> RSI 100 - 100 / 5.5.
    const r = run("rsi", fromCloses([10, 11, 10, 12, 13]), { length: 3 }).rsi;
    expect(r.slice(0, 3)).toEqual([null, null, null]);
    expect(r[3]!).toBeCloseTo(75, 9);
    expect(r[4]!).toBeCloseTo(100 - 100 / 5.5, 9);
  });

  it("ATR matches a hand-worked example including gaps", () => {
    const bars: Candle[] = [
      { time: 0, open: 9, high: 10, low: 8, close: 9, volume: 1 },
      { time: 1, open: 9, high: 12, low: 9, close: 11, volume: 1 },
      { time: 2, open: 11, high: 11, low: 10, close: 10, volume: 1 },
      { time: 3, open: 10, high: 15, low: 11, close: 14, volume: 1 },
    ];
    // true ranges 2, 3, 1, 5 -> seed (2+3+1)/3 = 2, next 2 + (5 - 2) / 3 = 3
    const a = run("atr", bars, { length: 3 }).atr;
    expect(a[2]!).toBeCloseTo(2, 10);
    expect(a[3]!).toBeCloseTo(3, 10);
  });

  it("RSI first value appears after `length` changes", () => {
    const r = run("rsi", randomCandles(50), { length: 14 }).rsi;
    expect(r.findIndex((x) => x !== null)).toBe(14);
  });

  it("MACD equals fast EMA minus slow EMA and the histogram is macd minus signal", () => {
    const c = randomCandles(120);
    const close = c.map((x) => x.close);
    const res = run("macd", c);
    const i = 100;
    expect(res.macd[i]!).toBeCloseTo(ema(close, 12)[i]! - ema(close, 26)[i]!, 9);
    expect(res.hist[i]!).toBeCloseTo(res.macd[i]! - res.signal[i]!, 9);
    expect(res.macd.findIndex((x) => x !== null)).toBe(25);
    expect(res.signal.findIndex((x) => x !== null)).toBe(33);
  });

  it("Bollinger bands sit two standard deviations around the average", () => {
    const c = randomCandles(60);
    const close = c.map((x) => x.close);
    const res = run("bb", c, { length: 20, mult: 2 });
    const i = 50;
    expect(res.basis[i]!).toBeCloseTo(sma(close, 20)[i]!, 9);
    expect(res.upper[i]! - res.basis[i]!).toBeCloseTo(2 * stdev(close, 20)[i]!, 9);
    expect(res.basis[i]! - res.lower[i]!).toBeCloseTo(2 * stdev(close, 20)[i]!, 9);
  });

  it("Bollinger %B is 0.5 at the middle and bandwidth is 0 for a flat market", () => {
    const flat = fromCloses(new Array(40).fill(100));
    expect(last(run("bbpb", flat).pb)).toBe(0.5);
    expect(last(run("bbw", flat).bw)).toBe(0);
  });

  it("Stochastic is 100 when the close is at the top of a rising range", () => {
    const c: Candle[] = Array.from({ length: 30 }, (_, i) => ({
      time: i * 60,
      open: 100 + i,
      high: 101 + i,
      low: 99 + i,
      close: 101 + i,
      volume: 1,
    }));
    const r = run("stoch", c);
    expect(last(r.k)).toBe(100);
    expect(last(r.d)).toBe(100);
  });

  it("Williams %R is 0 at the recent high", () => {
    const c: Candle[] = Array.from({ length: 30 }, (_, i) => ({
      time: i * 60,
      open: 100 + i,
      high: 101 + i,
      low: 99 + i,
      close: 101 + i,
      volume: 1,
    }));
    expect(last(run("willr", c).wr)).toBe(0);
  });

  it("ATR equals the candle range when nothing gaps", () => {
    const flat = fromCloses(new Array(40).fill(100), 1);
    expect(last(run("atr", flat).atr)).toBeCloseTo(2, 10);
  });

  it("OBV adds volume on up closes, subtracts on down closes and ignores flat ones", () => {
    const c = fromCloses([10, 11, 12, 11, 11, 13], 1, 100);
    c[1].volume = 10;
    c[2].volume = 20;
    c[3].volume = 5;
    c[4].volume = 50;
    c[5].volume = 7;
    expect(run("obv", c).obv).toEqual([0, 10, 30, 25, 25, 32]);
  });

  it("Donchian channel is the highest high and lowest low", () => {
    const c = fromCloses([5, 9, 7, 3, 6], 1);
    const r = run("donchian", c, { length: 3 });
    expect(r.upper[4]).toBe(8); // highs: 8, 4, 7 -> 8
    expect(r.lower[4]).toBe(2); // lows: 6, 2, 5 -> 2
    expect(r.mid[4]).toBe(5);
  });

  it("VWAP restarts every day", () => {
    const day = 86400;
    const c: Candle[] = [
      { time: 0, open: 10, high: 12, low: 8, close: 10, volume: 100 },
      { time: 3600, open: 10, high: 22, low: 18, close: 20, volume: 100 },
      { time: day, open: 50, high: 52, low: 48, close: 50, volume: 10 },
    ];
    const v = run("vwap", c).vwap;
    expect(v[0]).toBeCloseTo(10, 10);
    expect(v[1]).toBeCloseTo((10 + 20) / 2, 10);
    expect(v[2]).toBeCloseTo(50, 10);
  });

  it("CCI is 0 on a flat market", () => {
    expect(last(run("cci", fromCloses(new Array(40).fill(50))).cci)).toBe(0);
  });

  it("Aroon Up is 100 in a steady climb and Aroon Down is 0", () => {
    const up = fromCloses(Array.from({ length: 60 }, (_, i) => 100 + i));
    const r = run("aroon", up);
    expect(last(r.up)).toBe(100);
    expect(last(r.down)).toBe(0);
  });

  it("ADX is high in a strong trend with +DI above -DI", () => {
    const up = fromCloses(Array.from({ length: 120 }, (_, i) => 100 + i * 2));
    const r = run("adx", up);
    expect(last(r.adx)!).toBeGreaterThan(40);
    expect(last(r.plus)!).toBeGreaterThan(last(r.minus)!);
  });

  it("Supertrend shows an up line in a rising market and flips after a crash", () => {
    const closes = [
      ...Array.from({ length: 40 }, (_, i) => 100 + i),
      ...Array.from({ length: 40 }, (_, i) => 140 - i * 3),
    ];
    const r = run("supertrend", fromCloses(closes), { length: 10, mult: 3 });
    expect(r.up[39]).not.toBeNull();
    expect(r.down[39]).toBeNull();
    expect(last(r.down)).not.toBeNull();
    expect(last(r.up)).toBeNull();
    // Up-trend line stays below price.
    expect(r.up[39]!).toBeLessThan(closes[39]);
    expect(last(r.down)!).toBeGreaterThan(closes[79]);
  });

  it("Parabolic SAR trails below a rise, speeds up, and flips on a reversal", () => {
    const closes = [...Array.from({ length: 30 }, (_, i) => 100 + i), ...Array.from({ length: 30 }, (_, i) => 130 - i * 2)];
    const c = fromCloses(closes);
    const sar = run("psar", c).sar;
    for (let i = 5; i < 28; i++) {
      expect(sar[i]!).toBeLessThan(c[i].low);
      expect(sar[i]!).toBeGreaterThan(sar[i - 1]!);
    }
    expect(last(sar)!).toBeGreaterThan(last(c.map((x) => x.close) as Series)!);
  });

  it("Ichimoku conversion line is the middle of the 9-candle range and spans are shifted by the base length", () => {
    const c = fromCloses(Array.from({ length: 80 }, (_, i) => 100 + i));
    const def = INDICATOR_BY_ID.ichimoku;
    const r = computeIndicator(def, c);
    const i = 60;
    const hh = Math.max(...c.slice(i - 8, i + 1).map((x) => x.high));
    const ll = Math.min(...c.slice(i - 8, i + 1).map((x) => x.low));
    expect(r.tenkan[i]!).toBeCloseTo((hh + ll) / 2, 10);
    expect(def.shift!(defaultParams(def))).toEqual({ spanA: 26, spanB: 26, chikou: -26 });
  });

  it("Awesome Oscillator, momentum and ROC match their definitions", () => {
    const c = randomCandles(80);
    const close = c.map((x) => x.close);
    const i = 70;
    expect(run("mom", c, { length: 10 }).mom[i]!).toBeCloseTo(close[i] - close[i - 10], 9);
    expect(run("roc", c, { length: 12 }).roc[i]!).toBeCloseTo((100 * (close[i] - close[i - 12])) / close[i - 12], 9);
    const hl2 = c.map((x) => (x.high + x.low) / 2);
    expect(run("ao", c).ao[i]!).toBeCloseTo(sma(hl2, 5)[i]! - sma(hl2, 34)[i]!, 9);
  });

  it("Money Flow Index is 100 when every candle is up", () => {
    const up = fromCloses(Array.from({ length: 40 }, (_, i) => 100 + i));
    expect(last(run("mfi", up).mfi)).toBe(100);
  });

  it("Chaikin Money Flow is +1 when every close is at the high", () => {
    const c: Candle[] = Array.from({ length: 30 }, (_, i) => ({ time: i, open: 9, high: 10, low: 8, close: 10, volume: 100 }));
    expect(last(run("cmf", c).cmf)).toBeCloseTo(1, 10);
  });
});

describe("parameters and search", () => {
  it("clamps out-of-range parameters and fills missing ones", () => {
    const def = INDICATOR_BY_ID.rsi;
    expect(sanitizeParams(def, { length: 9999 }).length).toBe(500);
    expect(sanitizeParams(def, { length: -5 }).length).toBe(1);
    expect(sanitizeParams(def, {}).length).toBe(14);
    expect(sanitizeParams(def, { length: Number.NaN }).length).toBe(14);
  });

  it("bad parameters cannot crash an indicator", () => {
    const c = randomCandles(100);
    for (const def of INDICATORS) {
      const nasty = Object.fromEntries(def.params.map((p) => [p.key, 1e9]));
      expect(() => computeIndicator(def, c, nasty)).not.toThrow();
      const tiny = Object.fromEntries(def.params.map((p) => [p.key, -1e9]));
      expect(() => computeIndicator(def, c, tiny)).not.toThrow();
    }
  });

  it("finds indicators by name, id or description", () => {
    expect(searchIndicators("bollinger").map((d) => d.id)).toContain("bb");
    expect(searchIndicators("rsi").map((d) => d.id)).toContain("rsi");
    expect(searchIndicators("overbought").map((d) => d.id)).toContain("rsi");
    expect(searchIndicators("zzzzzz")).toEqual([]);
    expect(searchIndicators("").length).toBe(INDICATORS.length);
  });

  it("has at least 45 indicators across all four groups", () => {
    expect(INDICATORS.length).toBeGreaterThanOrEqual(45);
    expect(new Set(INDICATORS.map((d) => d.group)).size).toBe(4);
  });
});
