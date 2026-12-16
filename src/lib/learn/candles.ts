import type { Candle } from "../market/types";

/**
 * Candlestick pattern detector.
 *
 * Every rule looks backwards only, so a pattern found on a prefix of the data is found
 * identically on the full data. "Long" and "small" are measured against the average range
 * of the previous candles, so the same rules work on any price level and timeframe.
 * These are teaching rules, written for clarity. They are not a trading signal.
 */

export type Bias = "bullish" | "bearish" | "neutral";
export type Trend = "up" | "down" | "none";

export type PatternId =
  | "bullish_marubozu"
  | "bearish_marubozu"
  | "doji"
  | "dragonfly_doji"
  | "gravestone_doji"
  | "long_legged_doji"
  | "spinning_top"
  | "hammer"
  | "hanging_man"
  | "inverted_hammer"
  | "shooting_star"
  | "bullish_engulfing"
  | "bearish_engulfing"
  | "bullish_harami"
  | "bearish_harami"
  | "piercing_line"
  | "dark_cloud_cover"
  | "tweezer_bottom"
  | "tweezer_top"
  | "morning_star"
  | "evening_star"
  | "three_white_soldiers"
  | "three_black_crows"
  | "inside_bar";

export interface PatternHit {
  /** Index of the last candle of the pattern. */
  index: number;
  id: PatternId;
  bias: Bias;
  /** How many candles the pattern uses. */
  span: 1 | 2 | 3;
}

export const TREND_LOOKBACK = 5;
export const AVG_WINDOW = 10;

// ------------------------------------------------------------------ candle parts

const range = (c: Candle) => c.high - c.low;
const body = (c: Candle) => Math.abs(c.close - c.open);
const top = (c: Candle) => Math.max(c.open, c.close);
const bottom = (c: Candle) => Math.min(c.open, c.close);
const upper = (c: Candle) => c.high - top(c);
const lower = (c: Candle) => bottom(c) - c.low;
const isBull = (c: Candle) => c.close > c.open;
const isBear = (c: Candle) => c.close < c.open;
const mid = (c: Candle) => (c.open + c.close) / 2;

/** Average candle range over the `AVG_WINDOW` candles before index `i` (or the candle's own range at the very start). */
export function averageRange(candles: Candle[], i: number): number {
  const from = Math.max(0, i - AVG_WINDOW);
  let sum = 0;
  let n = 0;
  for (let k = from; k < i; k++) {
    sum += range(candles[k]);
    n++;
  }
  return n === 0 ? range(candles[i]) : sum / n;
}

/**
 * Direction of the move into candle `first`: compares the close just before it with the close
 * `TREND_LOOKBACK` candles earlier. The move must be at least 1.5 average candle ranges.
 */
export function trendBefore(candles: Candle[], first: number): Trend {
  const end = first - 1;
  const start = end - TREND_LOOKBACK;
  if (start < 0) return "none";
  const net = candles[end].close - candles[start].close;
  const avg = averageRange(candles, end);
  if (avg <= 0) return "none";
  if (net >= 1.5 * avg) return "up";
  if (net <= -1.5 * avg) return "down";
  return "none";
}

// ------------------------------------------------------------------ rules

interface Ctx {
  c: Candle[];
  i: number;
  avg: number;
}

interface Rule {
  id: PatternId;
  bias: Bias;
  span: 1 | 2 | 3;
  test: (x: Ctx) => boolean;
}

/** Body of a candle that counts as "long": at least half an average range. */
const isLongBody = (c: Candle, avg: number) => body(c) >= 0.5 * avg;
const isDojiShape = (c: Candle) => range(c) > 0 && body(c) <= 0.1 * range(c);
/** Single-candle patterns ignore very small candles, which carry little information. */
const significant = (c: Candle, avg: number) => range(c) >= 0.5 * avg;

function hammerShape(c: Candle): boolean {
  const r = range(c);
  return r > 0 && body(c) > 0.1 * r && lower(c) >= 2 * body(c) && upper(c) <= 0.1 * r;
}
function invertedShape(c: Candle): boolean {
  const r = range(c);
  return r > 0 && body(c) > 0.1 * r && upper(c) >= 2 * body(c) && lower(c) <= 0.1 * r;
}

const RULES: Rule[] = [
  // ---- one candle
  {
    id: "bullish_marubozu",
    bias: "bullish",
    span: 1,
    test: ({ c, i, avg }) => isBull(c[i]) && range(c[i]) >= 0.8 * avg && body(c[i]) >= 0.9 * range(c[i]),
  },
  {
    id: "bearish_marubozu",
    bias: "bearish",
    span: 1,
    test: ({ c, i, avg }) => isBear(c[i]) && range(c[i]) >= 0.8 * avg && body(c[i]) >= 0.9 * range(c[i]),
  },
  {
    id: "dragonfly_doji",
    bias: "bullish",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && isDojiShape(c[i]) && upper(c[i]) <= 0.1 * range(c[i]) && lower(c[i]) >= 0.6 * range(c[i]),
  },
  {
    id: "gravestone_doji",
    bias: "bearish",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && isDojiShape(c[i]) && lower(c[i]) <= 0.1 * range(c[i]) && upper(c[i]) >= 0.6 * range(c[i]),
  },
  {
    id: "long_legged_doji",
    bias: "neutral",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && isDojiShape(c[i]) && upper(c[i]) >= 0.3 * range(c[i]) && lower(c[i]) >= 0.3 * range(c[i]),
  },
  {
    id: "doji",
    bias: "neutral",
    span: 1,
    test: ({ c, i, avg }) => {
      const x = c[i];
      if (!significant(x, avg) || !isDojiShape(x)) return false;
      const r = range(x);
      const dragonfly = upper(x) <= 0.1 * r && lower(x) >= 0.6 * r;
      const gravestone = lower(x) <= 0.1 * r && upper(x) >= 0.6 * r;
      const longLegged = upper(x) >= 0.3 * r && lower(x) >= 0.3 * r;
      return !dragonfly && !gravestone && !longLegged;
    },
  },
  {
    id: "spinning_top",
    bias: "neutral",
    span: 1,
    test: ({ c, i, avg }) => {
      const x = c[i];
      const r = range(x);
      return significant(x, avg) && body(x) > 0.1 * r && body(x) <= 0.3 * r && upper(x) >= 0.25 * r && lower(x) >= 0.25 * r;
    },
  },
  {
    id: "hammer",
    bias: "bullish",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && hammerShape(c[i]) && trendBefore(c, i) === "down",
  },
  {
    id: "hanging_man",
    bias: "bearish",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && hammerShape(c[i]) && trendBefore(c, i) === "up",
  },
  {
    id: "inverted_hammer",
    bias: "bullish",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && invertedShape(c[i]) && trendBefore(c, i) === "down",
  },
  {
    id: "shooting_star",
    bias: "bearish",
    span: 1,
    test: ({ c, i, avg }) => significant(c[i], avg) && invertedShape(c[i]) && trendBefore(c, i) === "up",
  },

  // ---- two candles
  {
    id: "bullish_engulfing",
    bias: "bullish",
    span: 2,
    test: ({ c, i }) => {
      const p = c[i - 1];
      const x = c[i];
      return isBear(p) && isBull(x) && x.open <= p.close && x.close >= p.open && body(x) > body(p) && trendBefore(c, i - 1) === "down";
    },
  },
  {
    id: "bearish_engulfing",
    bias: "bearish",
    span: 2,
    test: ({ c, i }) => {
      const p = c[i - 1];
      const x = c[i];
      return isBull(p) && isBear(x) && x.open >= p.close && x.close <= p.open && body(x) > body(p) && trendBefore(c, i - 1) === "up";
    },
  },
  {
    id: "bullish_harami",
    bias: "bullish",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return (
        isBear(p) &&
        isLongBody(p, avg) &&
        (isBull(x) || isDojiShape(x)) &&
        top(x) <= top(p) &&
        bottom(x) >= bottom(p) &&
        body(x) <= 0.6 * body(p) &&
        trendBefore(c, i - 1) === "down"
      );
    },
  },
  {
    id: "bearish_harami",
    bias: "bearish",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return (
        isBull(p) &&
        isLongBody(p, avg) &&
        (isBear(x) || isDojiShape(x)) &&
        top(x) <= top(p) &&
        bottom(x) >= bottom(p) &&
        body(x) <= 0.6 * body(p) &&
        trendBefore(c, i - 1) === "up"
      );
    },
  },
  {
    id: "piercing_line",
    bias: "bullish",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return isBear(p) && isLongBody(p, avg) && isBull(x) && x.open < p.close && x.close > mid(p) && x.close < p.open && trendBefore(c, i - 1) === "down";
    },
  },
  {
    id: "dark_cloud_cover",
    bias: "bearish",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return isBull(p) && isLongBody(p, avg) && isBear(x) && x.open > p.close && x.close < mid(p) && x.close > p.open && trendBefore(c, i - 1) === "up";
    },
  },
  {
    id: "tweezer_bottom",
    bias: "bullish",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return (
        isBear(p) &&
        isBull(x) &&
        body(p) > 0.2 * range(p) &&
        body(x) > 0.2 * range(x) &&
        Math.abs(p.low - x.low) <= 0.1 * avg &&
        trendBefore(c, i - 1) === "down"
      );
    },
  },
  {
    id: "tweezer_top",
    bias: "bearish",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return (
        isBull(p) &&
        isBear(x) &&
        body(p) > 0.2 * range(p) &&
        body(x) > 0.2 * range(x) &&
        Math.abs(p.high - x.high) <= 0.1 * avg &&
        trendBefore(c, i - 1) === "up"
      );
    },
  },
  {
    id: "inside_bar",
    bias: "neutral",
    span: 2,
    test: ({ c, i, avg }) => {
      const p = c[i - 1];
      const x = c[i];
      return range(p) >= 0.8 * avg && x.high <= p.high && x.low >= p.low && range(x) < range(p);
    },
  },

  // ---- three candles
  {
    id: "morning_star",
    bias: "bullish",
    span: 3,
    test: ({ c, i, avg }) => {
      const a = c[i - 2];
      const b = c[i - 1];
      const x = c[i];
      return (
        isBear(a) &&
        body(a) >= 0.6 * avg &&
        body(b) <= 0.35 * body(a) &&
        top(b) <= a.close &&
        isBull(x) &&
        x.close > mid(a) &&
        trendBefore(c, i - 2) === "down"
      );
    },
  },
  {
    id: "evening_star",
    bias: "bearish",
    span: 3,
    test: ({ c, i, avg }) => {
      const a = c[i - 2];
      const b = c[i - 1];
      const x = c[i];
      return (
        isBull(a) &&
        body(a) >= 0.6 * avg &&
        body(b) <= 0.35 * body(a) &&
        bottom(b) >= a.close &&
        isBear(x) &&
        x.close < mid(a) &&
        trendBefore(c, i - 2) === "up"
      );
    },
  },
  {
    id: "three_white_soldiers",
    bias: "bullish",
    span: 3,
    test: ({ c, i }) => {
      const [a, b, x] = [c[i - 2], c[i - 1], c[i]];
      const solid = (k: Candle) => isBull(k) && body(k) >= 0.5 * range(k) && upper(k) <= 0.3 * range(k);
      return (
        solid(a) &&
        solid(b) &&
        solid(x) &&
        b.close > a.close &&
        x.close > b.close &&
        b.open >= a.open &&
        b.open <= a.close &&
        x.open >= b.open &&
        x.open <= b.close &&
        trendBefore(c, i - 2) !== "up"
      );
    },
  },
  {
    id: "three_black_crows",
    bias: "bearish",
    span: 3,
    test: ({ c, i }) => {
      const [a, b, x] = [c[i - 2], c[i - 1], c[i]];
      const solid = (k: Candle) => isBear(k) && body(k) >= 0.5 * range(k) && lower(k) <= 0.3 * range(k);
      return (
        solid(a) &&
        solid(b) &&
        solid(x) &&
        b.close < a.close &&
        x.close < b.close &&
        b.open <= a.open &&
        b.open >= a.close &&
        x.open <= b.open &&
        x.open >= b.close &&
        trendBefore(c, i - 2) !== "down"
      );
    },
  },
];

/** Patterns that finish on candle `i`. */
export function detectAt(candles: Candle[], i: number): PatternHit[] {
  if (i < 0 || i >= candles.length) return [];
  const x = candles[i];
  if (!(x.high >= x.low) || !Number.isFinite(x.open + x.high + x.low + x.close)) return [];
  const avg = averageRange(candles, i);
  if (!(avg > 0)) return [];
  const ctx: Ctx = { c: candles, i, avg };
  const hits: PatternHit[] = [];
  for (const rule of RULES) {
    if (i - (rule.span - 1) < 0) continue;
    if (rule.test(ctx)) hits.push({ index: i, id: rule.id, bias: rule.bias, span: rule.span });
  }
  return hits;
}

/** Every pattern in the series, in time order. */
export function detectPatterns(candles: Candle[]): PatternHit[] {
  const out: PatternHit[] = [];
  for (let i = 0; i < candles.length; i++) out.push(...detectAt(candles, i));
  return out;
}

export const ALL_PATTERN_IDS: PatternId[] = RULES.map((r) => r.id);
