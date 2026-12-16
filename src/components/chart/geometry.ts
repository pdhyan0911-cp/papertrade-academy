import { FIB_LEVELS, type DrawPoint } from "./model";

export interface XY {
  x: number;
  y: number;
}

export function distanceToSegment(p: XY, a: XY, b: XY): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len2 = dx * dx + dy * dy;
  if (len2 === 0) return Math.hypot(p.x - a.x, p.y - a.y);
  const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / len2));
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

/**
 * Where a ray that starts at `a` and passes through `b` leaves the box (0,0)-(w,h).
 * Returns `b` when the points coincide.
 */
export function rayEnd(a: XY, b: XY, w: number, h: number): XY {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (dx === 0 && dy === 0) return b;
  let t = Infinity;
  if (dx > 0) t = Math.min(t, (w - a.x) / dx);
  if (dx < 0) t = Math.min(t, (0 - a.x) / dx);
  if (dy > 0) t = Math.min(t, (h - a.y) / dy);
  if (dy < 0) t = Math.min(t, (0 - a.y) / dy);
  if (!Number.isFinite(t) || t < 1) t = Math.max(t, 1);
  return { x: a.x + dx * t, y: a.y + dy * t };
}

/** Price at a Fibonacci level. Level 0 is the end of the move, 1 is where it began. */
export function fibPrice(start: number, end: number, level: number): number {
  return end - (end - start) * level;
}

export function fibLevels(start: number, end: number): { level: number; price: number }[] {
  return FIB_LEVELS.map((level) => ({ level, price: fibPrice(start, end, level) }));
}

export interface Measurement {
  priceChange: number;
  percent: number | null;
  bars: number;
  seconds: number;
}

export function measure(a: DrawPoint, b: DrawPoint, barSeconds: number): Measurement {
  const seconds = b.t - a.t;
  return {
    priceChange: b.p - a.p,
    percent: a.p === 0 ? null : ((b.p - a.p) / a.p) * 100,
    bars: barSeconds > 0 ? Math.round(seconds / barSeconds) : 0,
    seconds,
  };
}

export function formatDuration(seconds: number): string {
  const s = Math.abs(seconds);
  const sign = seconds < 0 ? "-" : "";
  if (s < 3600) return `${sign}${Math.round(s / 60)}m`;
  if (s < 86400) return `${sign}${Math.round(s / 3600)}h`;
  return `${sign}${Math.round(s / 86400)}d`;
}

export interface Rect {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export function rectOf(a: XY, b: XY): Rect {
  return { left: Math.min(a.x, b.x), right: Math.max(a.x, b.x), top: Math.min(a.y, b.y), bottom: Math.max(a.y, b.y) };
}

/** Distance from a point to the outline of a rectangle (0 when on an edge), or to the inside if `filled`. */
export function distanceToRect(p: XY, r: Rect, filled = false): number {
  const inside = p.x >= r.left && p.x <= r.right && p.y >= r.top && p.y <= r.bottom;
  if (inside && filled) return 0;
  const corners: XY[] = [
    { x: r.left, y: r.top },
    { x: r.right, y: r.top },
    { x: r.right, y: r.bottom },
    { x: r.left, y: r.bottom },
  ];
  let best = Infinity;
  for (let i = 0; i < 4; i++) best = Math.min(best, distanceToSegment(p, corners[i], corners[(i + 1) % 4]));
  return best;
}

/** Convert a bar index to a time, stepping past the ends of the data when needed. */
export function indexToTime(times: number[], index: number, step: number): number {
  const n = times.length;
  if (n === 0) return 0;
  if (index >= 0 && index <= n - 1) {
    const lo = Math.floor(index);
    const hi = Math.min(n - 1, lo + 1);
    return times[lo] + (times[hi] - times[lo]) * (index - lo);
  }
  return index < 0 ? times[0] + index * step : times[n - 1] + (index - (n - 1)) * step;
}

/** Convert a time to a (fractional) bar index; the inverse of `indexToTime`. */
export function timeToIndex(times: number[], t: number, step: number): number {
  const n = times.length;
  if (n === 0) return 0;
  if (t <= times[0]) return (t - times[0]) / step;
  if (t >= times[n - 1]) return n - 1 + (t - times[n - 1]) / step;
  let lo = 0;
  let hi = n - 1;
  while (hi - lo > 1) {
    const mid = (lo + hi) >> 1;
    if (times[mid] <= t) lo = mid;
    else hi = mid;
  }
  return lo + (t - times[lo]) / (times[hi] - times[lo]);
}

/** Snap a price to the nearest of a bar's open, high, low and close when within `maxPixels`. */
export function magnetPrice(
  bar: { open: number; high: number; low: number; close: number },
  price: number,
  toY: (price: number) => number | null,
  maxPixels = 14,
): number {
  const y0 = toY(price);
  if (y0 === null) return price;
  let best = price;
  let bestD = maxPixels;
  for (const p of [bar.open, bar.high, bar.low, bar.close]) {
    const y = toY(p);
    if (y === null) continue;
    const d = Math.abs(y - y0);
    if (d <= bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}
