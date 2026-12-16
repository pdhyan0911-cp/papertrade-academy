import type { Candle } from "../market/types";
import {
  cleanNumber,
  cumulative,
  ema,
  empty,
  highest,
  lag,
  lowest,
  map1,
  map2,
  rma,
  sma,
  stdev,
  sum,
  wma,
  type Series,
} from "./core";

export type { Series };

export type Group = "trend" | "momentum" | "volatility" | "volume";
export type OutputKind = "line" | "histogram" | "dots";

export interface Param {
  key: string;
  label: string;
  default: number;
  min: number;
  max: number;
  step?: number;
}

export interface OutputDef {
  key: string;
  label: string;
  kind: OutputKind;
  /** Draw the first output a little thicker as the "main" line. */
  main?: boolean;
}

export type Params = Record<string, number>;

export interface IndicatorDef {
  id: string;
  name: string;
  group: Group;
  /** "overlay" draws on the price chart; "pane" gets its own panel underneath. */
  placement: "overlay" | "pane";
  params: Param[];
  outputs: OutputDef[];
  /** Horizontal guide lines for panel indicators, e.g. 30 and 70 for RSI. */
  levels?: number[];
  /** Fixed value range for bounded oscillators. */
  range?: [number, number];
  needsVolume?: boolean;
  /** Bars to move an output forwards (+) or backwards (-) when drawing (Ichimoku). */
  shift?: (p: Params) => Record<string, number>;
  summary: string;
  compute: (c: Candle[], p: Params) => Record<string, Series>;
}

const P = (key: string, label: string, def: number, min: number, max: number, step = 1): Param => ({
  key,
  label,
  default: def,
  min,
  max,
  step,
});

// ---------------------------------------------------------------- derived inputs

interface Inputs {
  open: Series;
  high: Series;
  low: Series;
  close: Series;
  volume: Series;
  hl2: Series;
  hlc3: Series;
  tr: Series;
}

function inputs(c: Candle[]): Inputs {
  const high = c.map((x) => x.high);
  const low = c.map((x) => x.low);
  const close = c.map((x) => x.close);
  return {
    open: c.map((x) => x.open),
    high,
    low,
    close,
    volume: c.map((x) => x.volume),
    hl2: c.map((x) => (x.high + x.low) / 2),
    hlc3: c.map((x) => (x.high + x.low + x.close) / 3),
    tr: c.map((x, i) => {
      if (i === 0) return x.high - x.low;
      const pc = c[i - 1].close;
      return Math.max(x.high - x.low, Math.abs(x.high - pc), Math.abs(x.low - pc));
    }),
  };
}

const n = (p: Params, key: string) => Math.max(1, Math.round(p[key]));

function atr(c: Candle[], len: number): Series {
  return rma(inputs(c).tr, len);
}

function rsiOf(close: Series, len: number): Series {
  const out = empty(close.length);
  const gain = close.map((x, i) => (i === 0 || x === null || close[i - 1] === null ? null : Math.max(x - close[i - 1]!, 0)));
  const loss = close.map((x, i) => (i === 0 || x === null || close[i - 1] === null ? null : Math.max(close[i - 1]! - x, 0)));
  const ag = rma(gain, len);
  const al = rma(loss, len);
  for (let i = 0; i < close.length; i++) {
    const g = ag[i];
    const l = al[i];
    if (g === null || l === null) continue;
    out[i] = l === 0 ? (g === 0 ? 50 : 100) : g === 0 ? 0 : 100 - 100 / (1 + g / l);
  }
  return out;
}

function stochOf(close: Series, high: Series, low: Series, len: number): Series {
  const hh = highest(high, len);
  const ll = lowest(low, len);
  return close.map((x, i) => {
    const h = hh[i];
    const l = ll[i];
    if (x === null || h === null || l === null) return null;
    return h === l ? 50 : (100 * (x - l)) / (h - l);
  });
}

function roc(close: Series, len: number): Series {
  const prev = lag(close, len);
  return map2(close, prev, (x, y) => (y === 0 ? null : (100 * (x - y)) / y));
}

function moneyFlowVolume(c: Candle[]): Series {
  return c.map((x) => {
    const range = x.high - x.low;
    const mfm = range === 0 ? 0 : (x.close - x.low - (x.high - x.close)) / range;
    return mfm * x.volume;
  });
}

// ---------------------------------------------------------------- definitions

const LEN = (d: number) => P("length", "Length", d, 1, 500);

export const INDICATORS: IndicatorDef[] = [
  // ------------------------------------------------------------ trend (overlay)
  {
    id: "sma",
    name: "Simple moving average",
    group: "trend",
    placement: "overlay",
    params: [LEN(20)],
    outputs: [{ key: "ma", label: "SMA", kind: "line", main: true }],
    summary: "Average of the last N closes. Smooths price to show direction.",
    compute: (c, p) => ({ ma: sma(inputs(c).close, n(p, "length")) }),
  },
  {
    id: "ema",
    name: "Exponential moving average",
    group: "trend",
    placement: "overlay",
    params: [LEN(20)],
    outputs: [{ key: "ma", label: "EMA", kind: "line", main: true }],
    summary: "Moving average that weights recent closes more heavily.",
    compute: (c, p) => ({ ma: ema(inputs(c).close, n(p, "length")) }),
  },
  {
    id: "wma",
    name: "Weighted moving average",
    group: "trend",
    placement: "overlay",
    params: [LEN(20)],
    outputs: [{ key: "ma", label: "WMA", kind: "line", main: true }],
    summary: "Moving average with linearly increasing weights.",
    compute: (c, p) => ({ ma: wma(inputs(c).close, n(p, "length")) }),
  },
  {
    id: "hma",
    name: "Hull moving average",
    group: "trend",
    placement: "overlay",
    params: [LEN(21)],
    outputs: [{ key: "ma", label: "HMA", kind: "line", main: true }],
    summary: "Fast, smooth moving average that lags less than a plain one.",
    compute: (c, p) => {
      const len = n(p, "length");
      const close = inputs(c).close;
      const raw = map2(wma(close, Math.max(1, Math.floor(len / 2))), wma(close, len), (a, b) => 2 * a - b);
      return { ma: wma(raw, Math.max(1, Math.round(Math.sqrt(len)))) };
    },
  },
  {
    id: "dema",
    name: "Double exponential moving average",
    group: "trend",
    placement: "overlay",
    params: [LEN(20)],
    outputs: [{ key: "ma", label: "DEMA", kind: "line", main: true }],
    summary: "Two EMAs combined to cut lag.",
    compute: (c, p) => {
      const len = n(p, "length");
      const e1 = ema(inputs(c).close, len);
      const e2 = ema(e1, len);
      return { ma: map2(e1, e2, (a, b) => 2 * a - b) };
    },
  },
  {
    id: "tema",
    name: "Triple exponential moving average",
    group: "trend",
    placement: "overlay",
    params: [LEN(20)],
    outputs: [{ key: "ma", label: "TEMA", kind: "line", main: true }],
    summary: "Three EMAs combined to cut lag even further.",
    compute: (c, p) => {
      const len = n(p, "length");
      const e1 = ema(inputs(c).close, len);
      const e2 = ema(e1, len);
      const e3 = ema(e2, len);
      return { ma: e1.map((a, i) => (a === null || e2[i] === null || e3[i] === null ? null : 3 * a - 3 * e2[i]! + e3[i]!)) };
    },
  },
  {
    id: "vwma",
    name: "Volume-weighted moving average",
    group: "trend",
    placement: "overlay",
    needsVolume: true,
    params: [LEN(20)],
    outputs: [{ key: "ma", label: "VWMA", kind: "line", main: true }],
    summary: "Moving average where busier candles count for more.",
    compute: (c, p) => {
      const { close, volume } = inputs(c);
      const len = n(p, "length");
      const pv = map2(close, volume, (a, b) => a * b);
      const num = sum(pv, len);
      const den = sum(volume, len);
      return { ma: map2(num, den, (a, b) => (b === 0 ? null : a / b)) };
    },
  },
  {
    id: "bb",
    name: "Bollinger Bands",
    group: "volatility",
    placement: "overlay",
    params: [LEN(20), P("mult", "Std dev", 2, 0.1, 10, 0.1)],
    outputs: [
      { key: "upper", label: "Upper", kind: "line" },
      { key: "basis", label: "Basis", kind: "line", main: true },
      { key: "lower", label: "Lower", kind: "line" },
    ],
    summary: "A moving average with bands N standard deviations away. Bands widen when price is volatile.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const len = n(p, "length");
      const basis = sma(close, len);
      const dev = map1(stdev(close, len), (x) => x * p.mult);
      return { upper: map2(basis, dev, (a, b) => a + b), basis, lower: map2(basis, dev, (a, b) => a - b) };
    },
  },
  {
    id: "keltner",
    name: "Keltner Channels",
    group: "volatility",
    placement: "overlay",
    params: [LEN(20), P("atrLength", "ATR length", 10, 1, 200), P("mult", "Multiplier", 2, 0.1, 10, 0.1)],
    outputs: [
      { key: "upper", label: "Upper", kind: "line" },
      { key: "basis", label: "Basis", kind: "line", main: true },
      { key: "lower", label: "Lower", kind: "line" },
    ],
    summary: "An EMA with bands set by average true range.",
    compute: (c, p) => {
      const basis = ema(inputs(c).close, n(p, "length"));
      const a = map1(atr(c, n(p, "atrLength")), (x) => x * p.mult);
      return { upper: map2(basis, a, (x, y) => x + y), basis, lower: map2(basis, a, (x, y) => x - y) };
    },
  },
  {
    id: "donchian",
    name: "Donchian Channels",
    group: "volatility",
    placement: "overlay",
    params: [LEN(20)],
    outputs: [
      { key: "upper", label: "Upper", kind: "line" },
      { key: "mid", label: "Middle", kind: "line", main: true },
      { key: "lower", label: "Lower", kind: "line" },
    ],
    summary: "Highest high and lowest low of the last N candles.",
    compute: (c, p) => {
      const { high, low } = inputs(c);
      const upper = highest(high, n(p, "length"));
      const lower = lowest(low, n(p, "length"));
      return { upper, mid: map2(upper, lower, (a, b) => (a + b) / 2), lower };
    },
  },
  {
    id: "envelope",
    name: "Moving average envelope",
    group: "trend",
    placement: "overlay",
    params: [LEN(20), P("percent", "Percent", 2.5, 0.1, 50, 0.1)],
    outputs: [
      { key: "upper", label: "Upper", kind: "line" },
      { key: "basis", label: "Basis", kind: "line", main: true },
      { key: "lower", label: "Lower", kind: "line" },
    ],
    summary: "A moving average with fixed-percentage bands above and below.",
    compute: (c, p) => {
      const basis = sma(inputs(c).close, n(p, "length"));
      return {
        upper: map1(basis, (x) => x * (1 + p.percent / 100)),
        basis,
        lower: map1(basis, (x) => x * (1 - p.percent / 100)),
      };
    },
  },
  {
    id: "vwap",
    name: "VWAP (resets each day)",
    group: "volume",
    placement: "overlay",
    needsVolume: true,
    params: [],
    outputs: [{ key: "vwap", label: "VWAP", kind: "line", main: true }],
    summary: "Volume-weighted average price since the start of the day. Meant for intraday timeframes.",
    compute: (c) => {
      const out = empty(c.length);
      let day = -1;
      let pv = 0;
      let vol = 0;
      for (let i = 0; i < c.length; i++) {
        const d = Math.floor(c[i].time / 86400);
        if (d !== day) {
          day = d;
          pv = 0;
          vol = 0;
        }
        const tp = (c[i].high + c[i].low + c[i].close) / 3;
        pv += tp * c[i].volume;
        vol += c[i].volume;
        out[i] = vol === 0 ? tp : pv / vol;
      }
      return { vwap: out };
    },
  },
  {
    id: "supertrend",
    name: "Supertrend",
    group: "trend",
    placement: "overlay",
    params: [P("length", "ATR length", 10, 1, 200), P("mult", "Multiplier", 3, 0.1, 20, 0.1)],
    outputs: [
      { key: "up", label: "Up", kind: "line", main: true },
      { key: "down", label: "Down", kind: "line" },
    ],
    summary: "A trailing line that flips above or below price when the trend changes.",
    compute: (c, p) => {
      const len = n(p, "length");
      const a = atr(c, len);
      const up = empty(c.length);
      const down = empty(c.length);
      let finalUpper = 0;
      let finalLower = 0;
      let dir = 1;
      let started = false;
      for (let i = 0; i < c.length; i++) {
        const av = a[i];
        if (av === null) continue;
        const hl2 = (c[i].high + c[i].low) / 2;
        const basicUpper = hl2 + p.mult * av;
        const basicLower = hl2 - p.mult * av;
        if (!started) {
          finalUpper = basicUpper;
          finalLower = basicLower;
          dir = c[i].close >= hl2 ? 1 : -1;
          started = true;
        } else {
          const pc = c[i - 1].close;
          finalUpper = basicUpper < finalUpper || pc > finalUpper ? basicUpper : finalUpper;
          finalLower = basicLower > finalLower || pc < finalLower ? basicLower : finalLower;
          if (dir === 1 && c[i].close < finalLower) dir = -1;
          else if (dir === -1 && c[i].close > finalUpper) dir = 1;
        }
        if (dir === 1) up[i] = finalLower;
        else down[i] = finalUpper;
      }
      return { up, down };
    },
  },
  {
    id: "psar",
    name: "Parabolic SAR",
    group: "trend",
    placement: "overlay",
    params: [P("start", "Start", 0.02, 0.001, 1, 0.001), P("step", "Step", 0.02, 0.001, 1, 0.001), P("max", "Max", 0.2, 0.01, 1, 0.01)],
    outputs: [{ key: "sar", label: "SAR", kind: "dots", main: true }],
    summary: "Dots that trail price and flip sides when the trend reverses.",
    compute: (c, p) => {
      const out = empty(c.length);
      if (c.length < 2) return { sar: out };
      let up = c[1].close >= c[0].close;
      let sar = up ? c[0].low : c[0].high;
      let ep = up ? c[1].high : c[1].low;
      let af = p.start;
      out[1] = sar;
      for (let i = 2; i < c.length; i++) {
        sar = sar + af * (ep - sar);
        if (up) {
          sar = Math.min(sar, c[i - 1].low, c[i - 2].low);
          if (c[i].low < sar) {
            up = false;
            sar = ep;
            ep = c[i].low;
            af = p.start;
          } else if (c[i].high > ep) {
            ep = c[i].high;
            af = Math.min(af + p.step, p.max);
          }
        } else {
          sar = Math.max(sar, c[i - 1].high, c[i - 2].high);
          if (c[i].high > sar) {
            up = true;
            sar = ep;
            ep = c[i].high;
            af = p.start;
          } else if (c[i].low < ep) {
            ep = c[i].low;
            af = Math.min(af + p.step, p.max);
          }
        }
        out[i] = sar;
      }
      return { sar: out };
    },
  },
  {
    id: "ichimoku",
    name: "Ichimoku lines",
    group: "trend",
    placement: "overlay",
    params: [P("conversion", "Conversion", 9, 1, 200), P("base", "Base", 26, 1, 200), P("spanB", "Span B", 52, 1, 400)],
    outputs: [
      { key: "tenkan", label: "Conversion", kind: "line", main: true },
      { key: "kijun", label: "Base", kind: "line" },
      { key: "spanA", label: "Span A", kind: "line" },
      { key: "spanB", label: "Span B", kind: "line" },
      { key: "chikou", label: "Lagging", kind: "line" },
    ],
    shift: (p) => ({ spanA: n(p, "base"), spanB: n(p, "base"), chikou: -n(p, "base") }),
    summary: "Five lines showing trend, momentum and support. Spans are drawn ahead of price; the lagging line behind.",
    compute: (c, p) => {
      const { high, low, close } = inputs(c);
      const mid = (len: number) => map2(highest(high, len), lowest(low, len), (a, b) => (a + b) / 2);
      const tenkan = mid(n(p, "conversion"));
      const kijun = mid(n(p, "base"));
      return {
        tenkan,
        kijun,
        spanA: map2(tenkan, kijun, (a, b) => (a + b) / 2),
        spanB: mid(n(p, "spanB")),
        chikou: close,
      };
    },
  },

  // ------------------------------------------------------------ momentum (panel)
  {
    id: "rsi",
    name: "Relative Strength Index",
    group: "momentum",
    placement: "pane",
    params: [LEN(14)],
    levels: [30, 70],
    range: [0, 100],
    outputs: [{ key: "rsi", label: "RSI", kind: "line", main: true }],
    summary: "Compares recent gains to losses on a 0 to 100 scale. Above 70 is often called overbought, below 30 oversold.",
    compute: (c, p) => ({ rsi: rsiOf(inputs(c).close, n(p, "length")) }),
  },
  {
    id: "macd",
    name: "MACD",
    group: "momentum",
    placement: "pane",
    params: [P("fast", "Fast", 12, 1, 200), P("slow", "Slow", 26, 1, 400), P("signal", "Signal", 9, 1, 100)],
    levels: [0],
    outputs: [
      { key: "hist", label: "Histogram", kind: "histogram" },
      { key: "macd", label: "MACD", kind: "line", main: true },
      { key: "signal", label: "Signal", kind: "line" },
    ],
    summary: "Difference between a fast and a slow EMA, with a signal line. Crossovers hint at momentum shifts.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const macd = map2(ema(close, n(p, "fast")), ema(close, n(p, "slow")), (a, b) => a - b);
      const signal = ema(macd, n(p, "signal"));
      return { macd, signal, hist: map2(macd, signal, (a, b) => a - b) };
    },
  },
  {
    id: "stoch",
    name: "Stochastic oscillator",
    group: "momentum",
    placement: "pane",
    params: [P("length", "%K length", 14, 1, 200), P("smoothK", "%K smoothing", 3, 1, 50), P("smoothD", "%D smoothing", 3, 1, 50)],
    levels: [20, 80],
    range: [0, 100],
    outputs: [
      { key: "k", label: "%K", kind: "line", main: true },
      { key: "d", label: "%D", kind: "line" },
    ],
    summary: "Shows where the close sits within the recent high to low range.",
    compute: (c, p) => {
      const { close, high, low } = inputs(c);
      const k = sma(stochOf(close, high, low, n(p, "length")), n(p, "smoothK"));
      return { k, d: sma(k, n(p, "smoothD")) };
    },
  },
  {
    id: "stochrsi",
    name: "Stochastic RSI",
    group: "momentum",
    placement: "pane",
    params: [P("rsiLength", "RSI length", 14, 1, 200), P("stochLength", "Stochastic length", 14, 1, 200), P("smoothK", "%K smoothing", 3, 1, 50), P("smoothD", "%D smoothing", 3, 1, 50)],
    levels: [20, 80],
    range: [0, 100],
    outputs: [
      { key: "k", label: "%K", kind: "line", main: true },
      { key: "d", label: "%D", kind: "line" },
    ],
    summary: "The stochastic formula applied to RSI. Reacts faster than RSI.",
    compute: (c, p) => {
      const r = rsiOf(inputs(c).close, n(p, "rsiLength"));
      const k = sma(stochOf(r, r, r, n(p, "stochLength")), n(p, "smoothK"));
      return { k, d: sma(k, n(p, "smoothD")) };
    },
  },
  {
    id: "cci",
    name: "Commodity Channel Index",
    group: "momentum",
    placement: "pane",
    params: [LEN(20)],
    levels: [-100, 100],
    outputs: [{ key: "cci", label: "CCI", kind: "line", main: true }],
    summary: "How far the typical price is from its average, in units of mean deviation.",
    compute: (c, p) => {
      const len = n(p, "length");
      const tp = inputs(c).hlc3;
      const ma = sma(tp, len);
      const out = empty(c.length);
      for (let i = 0; i < c.length; i++) {
        const m = ma[i];
        if (m === null) continue;
        let dev = 0;
        for (let k = i - len + 1; k <= i; k++) dev += Math.abs(tp[k]! - m);
        dev /= len;
        out[i] = dev === 0 ? 0 : (tp[i]! - m) / (0.015 * dev);
      }
      return { cci: out };
    },
  },
  {
    id: "willr",
    name: "Williams %R",
    group: "momentum",
    placement: "pane",
    params: [LEN(14)],
    levels: [-20, -80],
    range: [-100, 0],
    outputs: [{ key: "wr", label: "%R", kind: "line", main: true }],
    summary: "Like the stochastic, flipped: 0 is the recent high, -100 the recent low.",
    compute: (c, p) => {
      const { close, high, low } = inputs(c);
      const s = stochOf(close, high, low, n(p, "length"));
      return { wr: map1(s, (x) => x - 100) };
    },
  },
  {
    id: "roc",
    name: "Rate of change",
    group: "momentum",
    placement: "pane",
    params: [LEN(12)],
    levels: [0],
    outputs: [{ key: "roc", label: "ROC %", kind: "line", main: true }],
    summary: "Percentage change in price over the last N candles.",
    compute: (c, p) => ({ roc: roc(inputs(c).close, n(p, "length")) }),
  },
  {
    id: "mom",
    name: "Momentum",
    group: "momentum",
    placement: "pane",
    params: [LEN(10)],
    levels: [0],
    outputs: [{ key: "mom", label: "Momentum", kind: "line", main: true }],
    summary: "Price now minus price N candles ago.",
    compute: (c, p) => {
      const close = inputs(c).close;
      return { mom: map2(close, lag(close, n(p, "length")), (a, b) => a - b) };
    },
  },
  {
    id: "ao",
    name: "Awesome Oscillator",
    group: "momentum",
    placement: "pane",
    params: [P("fast", "Fast", 5, 1, 100), P("slow", "Slow", 34, 2, 200)],
    levels: [0],
    outputs: [{ key: "ao", label: "AO", kind: "histogram", main: true }],
    summary: "Fast minus slow average of the candle midpoints.",
    compute: (c, p) => {
      const hl2 = inputs(c).hl2;
      return { ao: map2(sma(hl2, n(p, "fast")), sma(hl2, n(p, "slow")), (a, b) => a - b) };
    },
  },
  {
    id: "trix",
    name: "TRIX",
    group: "momentum",
    placement: "pane",
    params: [LEN(15)],
    levels: [0],
    outputs: [{ key: "trix", label: "TRIX", kind: "line", main: true }],
    summary: "Percent change of a triple-smoothed EMA. Filters out small moves.",
    compute: (c, p) => {
      const len = n(p, "length");
      const e3 = ema(ema(ema(inputs(c).close, len), len), len);
      return { trix: map2(e3, lag(e3, 1), (a, b) => (b === 0 ? null : 100 * (a / b - 1))) };
    },
  },
  {
    id: "uo",
    name: "Ultimate Oscillator",
    group: "momentum",
    placement: "pane",
    params: [P("short", "Short", 7, 1, 100), P("mid", "Middle", 14, 1, 100), P("long", "Long", 28, 1, 200)],
    levels: [30, 70],
    range: [0, 100],
    outputs: [{ key: "uo", label: "UO", kind: "line", main: true }],
    summary: "Blends buying pressure over three time frames into one 0 to 100 reading.",
    compute: (c, p) => {
      const bp = c.map((x, i) => (i === 0 ? null : x.close - Math.min(x.low, c[i - 1].close)));
      const tr = c.map((x, i) => (i === 0 ? null : Math.max(x.high, c[i - 1].close) - Math.min(x.low, c[i - 1].close)));
      const avg = (len: number) => map2(sum(bp, len), sum(tr, len), (a, b) => (b === 0 ? 0.5 : a / b));
      const a1 = avg(n(p, "short"));
      const a2 = avg(n(p, "mid"));
      const a3 = avg(n(p, "long"));
      return {
        uo: a1.map((x, i) => (x === null || a2[i] === null || a3[i] === null ? null : (100 * (4 * x + 2 * a2[i]! + a3[i]!)) / 7)),
      };
    },
  },
  {
    id: "tsi",
    name: "True Strength Index",
    group: "momentum",
    placement: "pane",
    params: [P("long", "Long", 25, 1, 200), P("short", "Short", 13, 1, 100)],
    levels: [0],
    outputs: [{ key: "tsi", label: "TSI", kind: "line", main: true }],
    summary: "Double-smoothed momentum. Crossing zero hints at a trend change.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const pc = map2(close, lag(close, 1), (a, b) => a - b);
      const abs = map1(pc, Math.abs);
      const smooth = (s: Series) => ema(ema(s, n(p, "long")), n(p, "short"));
      return { tsi: map2(smooth(pc), smooth(abs), (a, b) => (b === 0 ? 0 : (100 * a) / b)) };
    },
  },
  {
    id: "ppo",
    name: "Percentage Price Oscillator",
    group: "momentum",
    placement: "pane",
    params: [P("fast", "Fast", 12, 1, 200), P("slow", "Slow", 26, 1, 400), P("signal", "Signal", 9, 1, 100)],
    levels: [0],
    outputs: [
      { key: "hist", label: "Histogram", kind: "histogram" },
      { key: "ppo", label: "PPO", kind: "line", main: true },
      { key: "signal", label: "Signal", kind: "line" },
    ],
    summary: "MACD expressed as a percentage, so it can be compared across price levels.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const slow = ema(close, n(p, "slow"));
      const ppo = map2(ema(close, n(p, "fast")), slow, (a, b) => (b === 0 ? null : (100 * (a - b)) / b));
      const signal = ema(ppo, n(p, "signal"));
      return { ppo, signal, hist: map2(ppo, signal, (a, b) => a - b) };
    },
  },
  {
    id: "cmo",
    name: "Chande Momentum Oscillator",
    group: "momentum",
    placement: "pane",
    params: [LEN(9)],
    levels: [-50, 50],
    range: [-100, 100],
    outputs: [{ key: "cmo", label: "CMO", kind: "line", main: true }],
    summary: "Up moves minus down moves, as a share of all moves, from -100 to 100.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const d = map2(close, lag(close, 1), (a, b) => a - b);
      const up = sum(map1(d, (x) => Math.max(x, 0)), n(p, "length"));
      const dn = sum(map1(d, (x) => Math.max(-x, 0)), n(p, "length"));
      return { cmo: map2(up, dn, (a, b) => (a + b === 0 ? 0 : (100 * (a - b)) / (a + b))) };
    },
  },
  {
    id: "dpo",
    name: "Detrended Price Oscillator",
    group: "momentum",
    placement: "pane",
    params: [LEN(20)],
    levels: [0],
    outputs: [{ key: "dpo", label: "DPO", kind: "line", main: true }],
    summary: "Removes the trend so cycles stand out.",
    compute: (c, p) => {
      const len = n(p, "length");
      const close = inputs(c).close;
      const back = lag(close, Math.floor(len / 2) + 1);
      return { dpo: map2(back, sma(close, len), (a, b) => a - b) };
    },
  },
  {
    id: "coppock",
    name: "Coppock Curve",
    group: "momentum",
    placement: "pane",
    params: [P("long", "Long ROC", 14, 1, 100), P("short", "Short ROC", 11, 1, 100), P("smooth", "WMA length", 10, 1, 100)],
    levels: [0],
    outputs: [{ key: "cc", label: "Coppock", kind: "line", main: true }],
    summary: "Smoothed sum of two rates of change. Built to spot long-term bottoms.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const sumRoc = map2(roc(close, n(p, "long")), roc(close, n(p, "short")), (a, b) => a + b);
      return { cc: wma(sumRoc, n(p, "smooth")) };
    },
  },
  {
    id: "aroon",
    name: "Aroon",
    group: "trend",
    placement: "pane",
    params: [LEN(25)],
    levels: [50],
    range: [0, 100],
    outputs: [
      { key: "up", label: "Aroon Up", kind: "line", main: true },
      { key: "down", label: "Aroon Down", kind: "line" },
    ],
    summary: "How recently the highest high and lowest low happened. Shows trend strength.",
    compute: (c, p) => {
      const len = n(p, "length");
      const up = empty(c.length);
      const down = empty(c.length);
      for (let i = len; i < c.length; i++) {
        let hi = i;
        let lo = i;
        for (let k = i - len; k <= i; k++) {
          if (c[k].high >= c[hi].high) hi = k;
          if (c[k].low <= c[lo].low) lo = k;
        }
        up[i] = (100 * (len - (i - hi))) / len;
        down[i] = (100 * (len - (i - lo))) / len;
      }
      return { up, down };
    },
  },
  {
    id: "adx",
    name: "Average Directional Index",
    group: "trend",
    placement: "pane",
    params: [LEN(14)],
    levels: [20, 40],
    range: [0, 100],
    outputs: [
      { key: "adx", label: "ADX", kind: "line", main: true },
      { key: "plus", label: "+DI", kind: "line" },
      { key: "minus", label: "-DI", kind: "line" },
    ],
    summary: "ADX measures how strong a trend is, not its direction. +DI and -DI show direction.",
    compute: (c, p) => {
      const len = n(p, "length");
      const { tr } = inputs(c);
      const plusDm = c.map((x, i) => {
        if (i === 0) return null;
        const up = x.high - c[i - 1].high;
        const dn = c[i - 1].low - x.low;
        return up > dn && up > 0 ? up : 0;
      });
      const minusDm = c.map((x, i) => {
        if (i === 0) return null;
        const up = x.high - c[i - 1].high;
        const dn = c[i - 1].low - x.low;
        return dn > up && dn > 0 ? dn : 0;
      });
      const trs = rma(tr.map((x, i) => (i === 0 ? null : x)), len);
      const plus = map2(rma(plusDm, len), trs, (a, b) => (b === 0 ? 0 : (100 * a) / b));
      const minus = map2(rma(minusDm, len), trs, (a, b) => (b === 0 ? 0 : (100 * a) / b));
      const dx = map2(plus, minus, (a, b) => (a + b === 0 ? 0 : (100 * Math.abs(a - b)) / (a + b)));
      return { adx: rma(dx, len), plus, minus };
    },
  },
  {
    id: "vortex",
    name: "Vortex Indicator",
    group: "trend",
    placement: "pane",
    params: [LEN(14)],
    levels: [1],
    outputs: [
      { key: "plus", label: "VI+", kind: "line", main: true },
      { key: "minus", label: "VI-", kind: "line" },
    ],
    summary: "Two lines that cross when the trend turns.",
    compute: (c, p) => {
      const len = n(p, "length");
      const vmPlus = c.map((x, i) => (i === 0 ? null : Math.abs(x.high - c[i - 1].low)));
      const vmMinus = c.map((x, i) => (i === 0 ? null : Math.abs(x.low - c[i - 1].high)));
      const tr = sum(inputs(c).tr.map((x, i) => (i === 0 ? null : x)), len);
      return {
        plus: map2(sum(vmPlus, len), tr, (a, b) => (b === 0 ? 0 : a / b)),
        minus: map2(sum(vmMinus, len), tr, (a, b) => (b === 0 ? 0 : a / b)),
      };
    },
  },

  // ------------------------------------------------------------ volatility (panel)
  {
    id: "atr",
    name: "Average True Range",
    group: "volatility",
    placement: "pane",
    params: [LEN(14)],
    outputs: [{ key: "atr", label: "ATR", kind: "line", main: true }],
    summary: "Average size of a candle's range. Larger means more volatile.",
    compute: (c, p) => ({ atr: atr(c, n(p, "length")) }),
  },
  {
    id: "stdev",
    name: "Standard deviation",
    group: "volatility",
    placement: "pane",
    params: [LEN(20)],
    outputs: [{ key: "sd", label: "Std dev", kind: "line", main: true }],
    summary: "How widely closes are spread around their average.",
    compute: (c, p) => ({ sd: stdev(inputs(c).close, n(p, "length")) }),
  },
  {
    id: "hv",
    name: "Historical volatility",
    group: "volatility",
    placement: "pane",
    params: [LEN(20)],
    outputs: [{ key: "hv", label: "HV %", kind: "line", main: true }],
    summary: "Standard deviation of per-candle log returns, in percent. Not annualised.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const ret = map2(close, lag(close, 1), (a, b) => (a > 0 && b > 0 ? Math.log(a / b) : null));
      return { hv: map1(stdev(ret, n(p, "length")), (x) => 100 * x) };
    },
  },
  {
    id: "bbpb",
    name: "Bollinger %B",
    group: "volatility",
    placement: "pane",
    params: [LEN(20), P("mult", "Std dev", 2, 0.1, 10, 0.1)],
    levels: [0, 0.5, 1],
    outputs: [{ key: "pb", label: "%B", kind: "line", main: true }],
    summary: "Where price sits inside the Bollinger Bands: 0 is the lower band, 1 the upper.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const basis = sma(close, n(p, "length"));
      const dev = map1(stdev(close, n(p, "length")), (x) => x * p.mult);
      return {
        pb: close.map((x, i) => {
          const b = basis[i];
          const d = dev[i];
          if (x === null || b === null || d === null) return null;
          return d === 0 ? 0.5 : (x - (b - d)) / (2 * d);
        }),
      };
    },
  },
  {
    id: "bbw",
    name: "Bollinger Bandwidth",
    group: "volatility",
    placement: "pane",
    params: [LEN(20), P("mult", "Std dev", 2, 0.1, 10, 0.1)],
    outputs: [{ key: "bw", label: "Bandwidth", kind: "line", main: true }],
    summary: "Width of the Bollinger Bands relative to the average. Low readings often come before big moves.",
    compute: (c, p) => {
      const close = inputs(c).close;
      const basis = sma(close, n(p, "length"));
      const dev = map1(stdev(close, n(p, "length")), (x) => x * p.mult);
      return { bw: map2(basis, dev, (b, d) => (b === 0 ? null : (2 * d) / b)) };
    },
  },

  // ------------------------------------------------------------ volume (panel)
  {
    id: "obv",
    name: "On-Balance Volume",
    group: "volume",
    placement: "pane",
    needsVolume: true,
    params: [],
    outputs: [{ key: "obv", label: "OBV", kind: "line", main: true }],
    summary: "Running total of volume: added on up candles, subtracted on down candles.",
    compute: (c) => {
      let acc = 0;
      return {
        obv: c.map((x, i) => {
          if (i > 0) {
            if (x.close > c[i - 1].close) acc += x.volume;
            else if (x.close < c[i - 1].close) acc -= x.volume;
          }
          return acc;
        }),
      };
    },
  },
  {
    id: "mfi",
    name: "Money Flow Index",
    group: "volume",
    placement: "pane",
    needsVolume: true,
    params: [LEN(14)],
    levels: [20, 80],
    range: [0, 100],
    outputs: [{ key: "mfi", label: "MFI", kind: "line", main: true }],
    summary: "Volume-weighted RSI. Above 80 suggests heavy buying, below 20 heavy selling.",
    compute: (c, p) => {
      const { hlc3, volume } = inputs(c);
      const flow = map2(hlc3, volume, (a, b) => a * b);
      const pos = flow.map((x, i) => (i === 0 || x === null ? null : hlc3[i]! > hlc3[i - 1]! ? x : 0));
      const neg = flow.map((x, i) => (i === 0 || x === null ? null : hlc3[i]! < hlc3[i - 1]! ? x : 0));
      return { mfi: map2(sum(pos, n(p, "length")), sum(neg, n(p, "length")), (a, b) => (b === 0 ? 100 : 100 - 100 / (1 + a / b))) };
    },
  },
  {
    id: "cmf",
    name: "Chaikin Money Flow",
    group: "volume",
    placement: "pane",
    needsVolume: true,
    params: [LEN(20)],
    levels: [0],
    outputs: [{ key: "cmf", label: "CMF", kind: "histogram", main: true }],
    summary: "Whether closes land near the high (buying) or the low (selling), weighted by volume.",
    compute: (c, p) => {
      const len = n(p, "length");
      return { cmf: map2(sum(moneyFlowVolume(c), len), sum(inputs(c).volume, len), (a, b) => (b === 0 ? 0 : a / b)) };
    },
  },
  {
    id: "adl",
    name: "Accumulation/Distribution",
    group: "volume",
    placement: "pane",
    needsVolume: true,
    params: [],
    outputs: [{ key: "adl", label: "A/D", kind: "line", main: true }],
    summary: "Running total of money flow volume. Divergence from price can warn of a turn.",
    compute: (c) => ({ adl: cumulative(moneyFlowVolume(c)) }),
  },
  {
    id: "force",
    name: "Force Index",
    group: "volume",
    placement: "pane",
    needsVolume: true,
    params: [LEN(13)],
    levels: [0],
    outputs: [{ key: "fi", label: "Force", kind: "histogram", main: true }],
    summary: "Price change times volume, smoothed. Shows how hard buyers or sellers are pushing.",
    compute: (c, p) => {
      const { close, volume } = inputs(c);
      const raw = map2(map2(close, lag(close, 1), (a, b) => a - b), volume, (a, b) => a * b);
      return { fi: ema(raw, n(p, "length")) };
    },
  },
  {
    id: "chaikinosc",
    name: "Chaikin Oscillator",
    group: "volume",
    placement: "pane",
    needsVolume: true,
    params: [P("fast", "Fast", 3, 1, 100), P("slow", "Slow", 10, 2, 200)],
    levels: [0],
    outputs: [{ key: "co", label: "Chaikin", kind: "line", main: true }],
    summary: "MACD applied to the Accumulation/Distribution line.",
    compute: (c, p) => {
      const adl = cumulative(moneyFlowVolume(c));
      return { co: map2(ema(adl, n(p, "fast")), ema(adl, n(p, "slow")), (a, b) => a - b) };
    },
  },
];

export const INDICATOR_BY_ID: Record<string, IndicatorDef> = Object.fromEntries(INDICATORS.map((d) => [d.id, d]));

export function defaultParams(def: IndicatorDef): Params {
  return Object.fromEntries(def.params.map((x) => [x.key, x.default]));
}

/** Keep parameters inside their allowed range; fall back to defaults for anything missing. */
export function sanitizeParams(def: IndicatorDef, raw: Partial<Params>): Params {
  const out: Params = {};
  for (const prm of def.params) {
    const v = Number(raw[prm.key]);
    out[prm.key] = Number.isFinite(v) ? Math.min(prm.max, Math.max(prm.min, v)) : prm.default;
  }
  return out;
}

/** Run an indicator and turn any NaN or Infinity into "no value". */
export function computeIndicator(def: IndicatorDef, candles: Candle[], raw: Partial<Params> = {}): Record<string, Series> {
  const result = def.compute(candles, sanitizeParams(def, raw));
  const out: Record<string, Series> = {};
  for (const [k, s] of Object.entries(result)) out[k] = s.map((x) => (x === null ? null : cleanNumber(x)));
  return out;
}

export const GROUP_LABEL: Record<Group, string> = {
  trend: "Trend",
  momentum: "Momentum",
  volatility: "Volatility",
  volume: "Volume",
};

export function searchIndicators(query: string): IndicatorDef[] {
  const q = query.trim().toLowerCase();
  if (!q) return INDICATORS;
  return INDICATORS.filter((d) => d.id.includes(q) || d.name.toLowerCase().includes(q) || d.summary.toLowerCase().includes(q));
}
