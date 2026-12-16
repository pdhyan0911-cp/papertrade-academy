/**
 * Small numeric building blocks for indicators.
 *
 * A series is an array the same length as the candles. `null` means "no value yet"
 * (warm-up). Nulls are only ever expected at the start of a series. Every helper
 * looks backwards only, so computing on a prefix of the candles gives exactly the
 * same numbers as computing on all of them. That matters for the live, forming candle.
 */

export type Series = (number | null)[];

export function empty(n: number): Series {
  return new Array<number | null>(n).fill(null);
}

export function firstValid(v: Series): number {
  for (let i = 0; i < v.length; i++) if (v[i] !== null) return i;
  return -1;
}

/** Previous value, or null at the start. */
export function lag(v: Series, k: number): Series {
  return v.map((_, i) => (i - k >= 0 ? v[i - k] : null));
}

export function map2(a: Series, b: Series, fn: (x: number, y: number) => number | null): Series {
  return a.map((x, i) => {
    const y = b[i];
    return x === null || y === null ? null : fn(x, y);
  });
}

export function map1(a: Series, fn: (x: number) => number | null): Series {
  return a.map((x) => (x === null ? null : fn(x)));
}

/** Window of the last `n` values ending at i, or null if any value is missing. */
function window(v: Series, i: number, n: number): number[] | null {
  if (n < 1 || i - n + 1 < 0) return null;
  const out: number[] = [];
  for (let k = i - n + 1; k <= i; k++) {
    const x = v[k];
    if (x === null) return null;
    out.push(x);
  }
  return out;
}

export function sum(v: Series, n: number): Series {
  return v.map((_, i) => {
    const w = window(v, i, n);
    return w ? w.reduce((a, b) => a + b, 0) : null;
  });
}

export function sma(v: Series, n: number): Series {
  return v.map((_, i) => {
    const w = window(v, i, n);
    return w ? w.reduce((a, b) => a + b, 0) / n : null;
  });
}

export function wma(v: Series, n: number): Series {
  const denom = (n * (n + 1)) / 2;
  return v.map((_, i) => {
    const w = window(v, i, n);
    if (!w) return null;
    let s = 0;
    for (let k = 0; k < n; k++) s += w[k] * (k + 1);
    return s / denom;
  });
}

/** Exponential average with a given smoothing factor, seeded with the first `n` values' mean. */
function seededAverage(v: Series, n: number, alpha: number): Series {
  const out = empty(v.length);
  const s = firstValid(v);
  if (s < 0 || s + n > v.length) return out;
  let prev = 0;
  for (let k = s; k < s + n; k++) {
    const x = v[k];
    if (x === null) return out;
    prev += x;
  }
  prev /= n;
  out[s + n - 1] = prev;
  for (let i = s + n; i < v.length; i++) {
    const x = v[i];
    if (x === null) continue;
    prev = prev + alpha * (x - prev);
    out[i] = prev;
  }
  return out;
}

/** Standard exponential moving average (alpha = 2 / (n + 1)). */
export function ema(v: Series, n: number): Series {
  return seededAverage(v, n, 2 / (n + 1));
}

/** Wilder's smoothing (alpha = 1 / n), used by RSI, ATR and ADX. */
export function rma(v: Series, n: number): Series {
  return seededAverage(v, n, 1 / n);
}

/** Population standard deviation over a window. */
export function stdev(v: Series, n: number): Series {
  return v.map((_, i) => {
    const w = window(v, i, n);
    if (!w) return null;
    const mean = w.reduce((a, b) => a + b, 0) / n;
    const variance = w.reduce((a, b) => a + (b - mean) * (b - mean), 0) / n;
    return Math.sqrt(variance);
  });
}

export function highest(v: Series, n: number): Series {
  return v.map((_, i) => {
    const w = window(v, i, n);
    return w ? Math.max(...w) : null;
  });
}

export function lowest(v: Series, n: number): Series {
  return v.map((_, i) => {
    const w = window(v, i, n);
    return w ? Math.min(...w) : null;
  });
}

/** Running total from the first value. */
export function cumulative(v: Series): Series {
  let acc = 0;
  return v.map((x) => {
    if (x === null) return null;
    acc += x;
    return acc;
  });
}

export function cleanNumber(x: number): number | null {
  return Number.isFinite(x) ? x : null;
}
