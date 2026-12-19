import type { AssetClass, Candle, Instrument, Interval } from "../types";
import { INTERVAL_SECONDS } from "../types";
import { marketStatusForExchange } from "../hours";
import type { Provider, Snapshot } from "./types";

/**
 * Deterministic demo prices. Used only when real feeds are unreachable
 * (or MARKET_DATA_MODE=demo) and always labelled "Demo data" in the UI.
 * The price is a pure function of (symbol, time), so any interval, any
 * reload and any server instance agree with each other.
 */

function hash32(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function rand01(seed: number, n: number): number {
  let x = (seed ^ Math.imul(n | 0, 0x9e3779b1)) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b) >>> 0;
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35) >>> 0;
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

const VOLATILITY: Record<AssetClass, number> = {
  equity_in: 0.0012,
  equity_us: 0.001,
  crypto: 0.0025,
  forex: 0.0003,
  commodity: 0.0009,
  index: 0.0005,
  option: 0,
  future: 0,
};

const VOLUME_PER_MINUTE: Record<AssetClass, number> = {
  equity_in: 9000,
  equity_us: 60000,
  crypto: 12,
  forex: 400000,
  commodity: 800,
  index: 0,
  option: 0,
  future: 0,
};

const smooth = (x: number) => x * x * (3 - 2 * x);

function dayShift(seed: number, day: number): number {
  return (rand01(seed ^ 0x51ed270b, day) - 0.5) * 0.04; // up to +/-2% between days
}

/** Price at an exact unix second. */
export function demoPriceAt(inst: Instrument, tSec: number): number {
  const seed = hash32(inst.symbol);
  const m = tSec / 60;
  const days = m / 1440;
  const d0 = Math.floor(days);
  const frac = days - d0;
  const shift = dayShift(seed, d0) * (1 - smooth(frac)) + dayShift(seed, d0 + 1) * smooth(frac);
  const p1 = rand01(seed, 1) * 6.28;
  const p2 = rand01(seed, 2) * 6.28;
  const p3 = rand01(seed, 3) * 6.28;
  const p4 = rand01(seed, 4) * 6.28;
  const p5 = rand01(seed, 5) * 6.28;
  const vol = VOLATILITY[inst.class];
  const trend = 0.1 * Math.sin(days / 41 + p1) + 0.05 * Math.sin(days / 11 + p2) + 0.02 * Math.sin(days / 3.1 + p3);
  const intraday = 0.005 * Math.sin(m / 230 + p4) + 0.002 * Math.sin(m / 37 + p5);
  const minuteIndex = Math.floor(m);
  const noise = (rand01(seed ^ 0xa5a5a5a5, minuteIndex) - 0.5) * vol * 1.6;
  return inst.demoBase * Math.exp(trend + shift + intraday + noise);
}

function isSessionBased(inst: Instrument): boolean {
  return inst.class !== "crypto";
}

function openAt(inst: Instrument, tSec: number): boolean {
  if (!isSessionBased(inst)) return true;
  return marketStatusForExchange(inst.exchange, new Date(tSec * 1000)).open;
}

function alignedStart(tSec: number, interval: Interval): number {
  const step = INTERVAL_SECONDS[interval];
  if (interval === "1w") {
    const monday = 4 * 86400; // epoch day 0 is a Thursday
    return Math.floor((tSec - monday) / step) * step + monday;
  }
  return Math.floor(tSec / step) * step;
}

function buildCandle(inst: Instrument, t: number, interval: Interval): Candle | null {
  const step = INTERVAL_SECONDS[interval];
  const seed = hash32(inst.symbol);
  const samples = interval === "1m" ? 1 : Math.min(48, Math.max(2, Math.round(step / 60)));
  const wickBase = VOLATILITY[inst.class] * 0.6;

  let first: number | null = null;
  let last = 0;
  let high = -Infinity;
  let low = Infinity;
  let openMinutes = 0;
  for (let k = 0; k < samples; k++) {
    const ts = t + Math.floor((k * step) / samples);
    if (!openAt(inst, ts)) continue;
    const p = demoPriceAt(inst, ts);
    if (first === null) first = p;
    last = p;
    if (p > high) high = p;
    if (p < low) low = p;
    openMinutes += step / samples / 60;
  }
  if (first === null) return null;
  const wick = rand01(seed, Math.floor(t / 60) ^ 0x77) * wickBase;
  const wick2 = rand01(seed, Math.floor(t / 60) ^ 0x99) * wickBase;
  const open = first;
  const close = last;
  const hi = Math.max(high, open, close) * (1 + wick);
  const lo = Math.min(low, open, close) * (1 - wick2);
  const volRand = 0.5 + rand01(seed, Math.floor(t / 60) ^ 0x33);
  return {
    time: t,
    open,
    high: hi,
    low: lo,
    close,
    volume: Math.round(VOLUME_PER_MINUTE[inst.class] * openMinutes * volRand * 100) / 100,
  };
}

function demoCandles(inst: Instrument, interval: Interval, limit: number, endSec: number): Candle[] {
  const step = INTERVAL_SECONDS[interval];
  const out: Candle[] = [];
  let t = alignedStart(endSec, interval);
  let guard = 0;
  const maxIter = limit * 12 + 4000;
  while (out.length < limit && guard++ < maxIter) {
    const daily = interval === "1d" || interval === "1w";
    let skip = false;
    if (daily && isSessionBased(inst)) {
      const dow = new Date((t + 43200) * 1000).getUTCDay();
      if (interval === "1d" && (dow === 0 || dow === 6)) skip = true;
    } else if (!daily && isSessionBased(inst) && !openAt(inst, t)) {
      skip = true;
    }
    if (!skip) {
      const c = buildCandle(inst, t, interval);
      if (c) out.push(c);
    }
    t -= step;
  }
  return out.reverse();
}

export const demoProvider: Provider = {
  name: "demo",
  supports: () => true,

  async candles(inst, interval, limit, endSec) {
    return demoCandles(inst, interval, limit, endSec);
  },

  async snapshot(inst, endSec): Promise<Snapshot> {
    const recent = demoCandles(inst, "1m", 900, endSec);
    if (recent.length === 0) {
      const p = demoPriceAt(inst, endSec);
      return { minuteCandles: [], prevClose: p };
    }
    // The latest session is the trailing run of candles with no gap over two minutes.
    let start = recent.length - 1;
    while (start > 0 && recent[start].time - recent[start - 1].time <= 120) start--;
    let session = recent.slice(start);
    let prevClose: number;
    if (inst.class === "crypto") {
      session = session.slice(-720);
      prevClose = demoPriceAt(inst, endSec - 24 * 3600);
    } else {
      prevClose = start > 0 ? recent[start - 1].close : session[0].open;
    }
    return { minuteCandles: session, prevClose };
  },
};
