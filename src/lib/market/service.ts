import { deriveContractCandles, deriveContractQuote, type DerivativeSpec } from "./derivatives";
import { getInstrument } from "./instruments";
import { delayMinutes, marketStatus } from "./hours";
import { demoProvider } from "./providers/demo";
import { krakenProvider } from "./providers/kraken";
import { twelveProvider } from "./providers/twelvedata";
import { yahooProvider } from "./providers/yahoo";
import { FeedSkip, type Provider } from "./providers/types";
import {
  INTERVAL_SECONDS,
  type Candle,
  type DataSource,
  type Instrument,
  type Interval,
  type Quote,
  type QuoteCurrency,
} from "./types";

/**
 * MARKET_DATA_MODE:
 *   auto (default)  real feeds first, labelled demo data if a feed fails
 *   real            real feeds only, errors surface
 *   demo            always demo data (offline development)
 */
type Mode = "auto" | "demo" | "real";
function mode(): Mode {
  const m = process.env.MARKET_DATA_MODE;
  return m === "demo" || m === "real" ? m : "auto";
}

export function dataMode(): Mode {
  return mode();
}

type Entry<T> = { value: T; expires: number };
type State = {
  cache: Map<string, Entry<unknown>>;
  inflight: Map<string, Promise<unknown>>;
  breaker: Map<string, { fails: number; until: number }>;
  health: Map<string, { ok: boolean; at: number; error?: string }>;
};
const g = globalThis as unknown as { __ptMarket?: State };
const state: State = (g.__ptMarket ??= { cache: new Map(), inflight: new Map(), breaker: new Map(), health: new Map() });
state.health ??= new Map();

/** Last result per real data provider, for the health page. Messages hold no secrets (HTTP status and host only). */
export function providerHealth(): Record<string, { ok: boolean; secondsAgo: number; error?: string }> {
  const out: Record<string, { ok: boolean; secondsAgo: number; error?: string }> = {};
  for (const [name, h] of state.health) {
    out[name] = { ok: h.ok, secondsAgo: Math.round((Date.now() - h.at) / 1000), ...(h.error ? { error: h.error } : {}) };
  }
  return out;
}

/** Shared cache with in-flight de-duplication. Serves stale data if a refresh fails. */
async function cached<T>(key: string, ttlMs: number, load: () => Promise<T>, ttlFor?: (value: T) => number): Promise<T> {
  const now = Date.now();
  const hit = state.cache.get(key) as Entry<T> | undefined;
  if (hit && hit.expires > now) return hit.value;
  const running = state.inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = load()
    .then((value) => {
      state.cache.set(key, { value, expires: Date.now() + (ttlFor ? ttlFor(value) : ttlMs) });
      if (state.cache.size > 3000) {
        const t = Date.now() - 600_000;
        for (const [k, e] of state.cache) if (e.expires < t) state.cache.delete(k);
      }
      return value;
    })
    .catch((err) => {
      if (hit) return hit.value;
      throw err;
    })
    .finally(() => {
      state.inflight.delete(key);
    });
  state.inflight.set(key, p);
  return p;
}

function breakerOpen(name: string): boolean {
  const b = state.breaker.get(name);
  return !!b && b.until > Date.now();
}
function recordFail(name: string) {
  const b = state.breaker.get(name) ?? { fails: 0, until: 0 };
  b.fails += 1;
  if (b.fails >= 4) {
    b.until = Date.now() + 60_000;
    b.fails = 0;
  }
  state.breaker.set(name, b);
}
function recordOk(name: string) {
  state.breaker.delete(name);
}

async function withProviders<T>(
  inst: Instrument,
  run: (p: Provider) => Promise<T>,
): Promise<{ value: T; source: DataSource }> {
  const chain: Provider[] = [];
  if (mode() !== "demo") {
    if (krakenProvider.supports(inst)) chain.push(krakenProvider);
    else {
      if (twelveProvider.supports(inst)) chain.push(twelveProvider);
      if (yahooProvider.supports(inst)) chain.push(yahooProvider);
    }
  }
  if (mode() !== "real") chain.push(demoProvider);

  let lastErr: unknown = new Error("No market data provider available");
  for (const p of chain) {
    const isReal = p.name !== "demo";
    if (isReal && breakerOpen(p.name)) {
      lastErr = new Error(`${p.name} is paused after repeated failures`);
      continue;
    }
    try {
      const value = await run(p);
      if (isReal) {
        recordOk(p.name);
        state.health.set(p.name, { ok: true, at: Date.now() });
      }
      return { value, source: p.name };
    } catch (err) {
      lastErr = err;
      if (isReal) {
        const message = (err instanceof Error ? err.message : String(err)).slice(0, 200);
        state.health.set(p.name, { ok: false, at: Date.now(), error: message });
        // A rate limit or an unsupported symbol is not the provider being unhealthy.
        if (!(err instanceof FeedSkip)) {
          recordFail(p.name);
          console.warn(`[market] ${p.name} failed for ${inst.symbol}: ${message}`);
        }
      }
    }
  }
  throw lastErr;
}

/** True when a real feed is expected to serve this instrument, so a demo answer is a temporary miss. */
function expectsReal(inst: Instrument): boolean {
  return mode() !== "demo" && (krakenProvider.supports(inst) || twelveProvider.supports(inst) || yahooProvider.supports(inst));
}

/** Keep real data that expired recently instead of replacing it with demo data after a failed refresh. */
function keepRealIfStale<T extends { source: DataSource }>(key: string, fresh: T): T {
  if (fresh.source !== "demo") return fresh;
  const prior = state.cache.get(key) as Entry<T> | undefined;
  if (prior && prior.value.source !== "demo" && prior.expires > Date.now() - 1_800_000) return prior.value;
  return fresh;
}

/** Slow feeds (Twelve Data's free plan) are cached for minutes. The data is 15 minutes behind anyway. */
const DEMO_RETRY_MS = 20_000;

type SnapshotData = { minuteCandles: Candle[]; prevClose: number; source: DataSource };

function nowSec(): number {
  return Math.floor(Date.now() / 1000);
}

async function getSnapshot(inst: Instrument): Promise<SnapshotData> {
  const ttl = inst.class === "crypto" ? 20_000 : twelveProvider.supports(inst) ? 300_000 : 60_000;
  const key = `snap|${inst.symbol}`;
  return cached(
    key,
    ttl,
    async () => {
      const cutoff = nowSec() - delayMinutes(inst) * 60;
      const { value, source } = await withProviders(inst, (p) => p.snapshot(inst, cutoff));
      return keepRealIfStale(key, { ...value, source });
    },
    (v) => (v.source === "demo" && expectsReal(inst) ? Math.min(ttl, DEMO_RETRY_MS) : ttl),
  );
}

function buildQuote(inst: Instrument, snap: SnapshotData): Quote {
  const now = nowSec();
  const delay = delayMinutes(inst);
  const cutoff = now - delay * 60;
  // Only complete one-minute candles at or before the delayed time are visible.
  const visible = snap.minuteCandles.filter((c) => c.time + 60 <= cutoff);
  const status = marketStatus(inst, new Date(now * 1000));

  if (visible.length === 0) {
    const p = snap.prevClose;
    return {
      symbol: inst.symbol,
      price: p,
      prevClose: snap.prevClose,
      change: 0,
      changePct: 0,
      dayHigh: p,
      dayLow: p,
      dayOpen: p,
      volume: 0,
      asOf: cutoff,
      delayMin: delay,
      source: snap.source,
      currency: inst.quoteCurrency,
      marketOpen: status.open,
      ...(status.note ? { marketNote: status.note } : {}),
    };
  }

  const last = visible[visible.length - 1];
  let high = -Infinity;
  let low = Infinity;
  let volume = 0;
  for (const c of visible) {
    if (c.high > high) high = c.high;
    if (c.low < low) low = c.low;
    volume += c.volume;
  }
  const price = last.close;
  const change = price - snap.prevClose;
  return {
    symbol: inst.symbol,
    price,
    prevClose: snap.prevClose,
    change,
    changePct: snap.prevClose ? (change / snap.prevClose) * 100 : 0,
    dayHigh: high,
    dayLow: low,
    dayOpen: visible[0].open,
    volume,
    asOf: last.time + 60,
    delayMin: delay,
    source: snap.source,
    currency: inst.quoteCurrency,
    marketOpen: status.open,
    ...(status.note ? { marketNote: status.note } : {}),
  };
}

/** Contracts have no feed of their own. Their prices are modelled from the underlying's delayed quote. */
async function underlyingOf(inst: Instrument): Promise<{ d: DerivativeSpec; u: Instrument }> {
  const d = inst.derivative as DerivativeSpec;
  const u = getInstrument(d.underlying);
  if (!u) throw new Error(`Unknown underlying: ${d.underlying}`);
  return { d, u };
}

export async function getQuote(symbol: string): Promise<Quote> {
  const inst = getInstrument(symbol);
  if (!inst) throw new Error(`Unknown instrument: ${symbol}`);
  if (inst.derivative) {
    const { d, u } = await underlyingOf(inst);
    const uq = await getQuote(u.symbol);
    const status = marketStatus(inst, new Date());
    return deriveContractQuote(symbol, d, u, d.market, uq, status.open, status.note);
  }
  const snap = await getSnapshot(inst);
  return buildQuote(inst, snap);
}

async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const i = next++;
      out[i] = await fn(items[i]);
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

/** Quotes for many symbols. A failing symbol is left out instead of failing the batch. */
export async function getQuotes(symbols: string[]): Promise<Record<string, Quote>> {
  const unique = [...new Set(symbols)].filter((s) => getInstrument(s));
  const results = await mapLimit(unique, 6, async (s) => {
    try {
      return await getQuote(s);
    } catch {
      return null;
    }
  });
  const out: Record<string, Quote> = {};
  for (const q of results) if (q) out[q.symbol] = q;
  return out;
}

export interface CandleResult {
  candles: Candle[];
  source: DataSource;
  delayMin: number;
  asOf: number;
}

export async function getCandles(symbol: string, interval: Interval, limit = 300): Promise<CandleResult> {
  const inst = getInstrument(symbol);
  if (!inst) throw new Error(`Unknown instrument: ${symbol}`);
  if (inst.derivative) {
    const { d, u } = await underlyingOf(inst);
    const res = await getCandles(u.symbol, interval, limit);
    return { ...res, candles: deriveContractCandles(d, u, d.market, res.candles) };
  }
  const delay = delayMinutes(inst);
  const slow = twelveProvider.supports(inst);
  const ttl = slow
    ? interval === "1d" || interval === "1w" ? 1_800_000 : 300_000
    : interval === "1m" ? 30_000 : interval === "1d" || interval === "1w" ? 300_000 : 120_000;

  const ckey = `c|${symbol}|${interval}`;
  const raw = await cached(
    ckey,
    ttl,
    async () => {
      const cutoff = nowSec() - delay * 60;
      const { value, source } = await withProviders(inst, (p) => p.candles(inst, interval, 700, cutoff));
      return keepRealIfStale(ckey, { candles: value, source });
    },
    (v) => (v.source === "demo" && expectsReal(inst) ? Math.min(ttl, DEMO_RETRY_MS) : ttl),
  );

  const quote = await getQuote(symbol);
  const cutoff = nowSec() - delay * 60;
  const step = INTERVAL_SECONDS[interval];
  const visible = raw.candles.filter((c) => c.time <= cutoff).map((c) => ({ ...c }));

  // The candle still forming at the delayed time must not reveal newer prices.
  const last = visible[visible.length - 1];
  if (last && last.time + step > cutoff) {
    const p = quote.price;
    if (interval === "1d") {
      if (Math.floor(last.time / 86400) === Math.floor(quote.asOf / 86400)) {
        last.open = quote.dayOpen;
        last.high = quote.dayHigh;
        last.low = quote.dayLow;
        last.close = p;
      }
    } else if (interval === "1w") {
      last.high = Math.max(last.open, p, quote.dayHigh);
      last.low = Math.min(last.open, p, quote.dayLow);
      last.close = p;
    } else {
      last.close = p;
      last.high = Math.max(last.open, p);
      last.low = Math.min(last.open, p);
    }
  }

  return {
    candles: visible.slice(-limit),
    source: raw.source,
    delayMin: delay,
    asOf: quote.asOf,
  };
}

/** Complete one-minute candles visible at the delayed time, for order matching. */
export async function getVisibleMinuteCandles(symbol: string): Promise<Candle[]> {
  const inst = getInstrument(symbol);
  if (!inst) throw new Error(`Unknown instrument: ${symbol}`);
  if (inst.derivative) {
    const { d, u } = await underlyingOf(inst);
    return deriveContractCandles(d, u, d.market, await getVisibleMinuteCandles(u.symbol));
  }
  const snap = await getSnapshot(inst);
  const cutoff = nowSec() - delayMinutes(inst) * 60;
  return snap.minuteCandles.filter((c) => c.time + 60 <= cutoff);
}

/**
 * The closing price of an instrument on one trading date (YYYYMMDD), or null while it is not known.
 * Used to settle contracts. Only returns a value once the delayed feed has passed the session close.
 */
export async function getCloseOn(symbol: string, ymd: string): Promise<number | null> {
  const { candles } = await getCandles(symbol, "1d", 120);
  const iso = `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
  const c = candles.find((k) => new Date(k.time * 1000).toISOString().slice(0, 10) === iso);
  return c && c.close > 0 ? c.close : null;
}

/** USD value of one unit of each quote currency. Falls back to fixed rates if feeds fail. */
export type FxRates = Record<QuoteCurrency, number>;

export async function getFxRates(): Promise<FxRates> {
  return cached("fx", 300_000, async () => {
    const out: FxRates = { USD: 1, INR: 1 / 89, JPY: 1 / 155, CAD: 1 / 1.39, CHF: 1 / 0.8, GBP: 1.33, AUD: 0.66, NZD: 0.58 };
    // "inverse" pairs are quoted as USD/XXX, so one XXX is 1/price dollars; the rest are quoted as XXX/USD.
    const pairs: Array<[QuoteCurrency, string, "inverse" | "direct"]> = [
      ["INR", "FX:USDINR", "inverse"],
      ["JPY", "FX:USDJPY", "inverse"],
      ["CAD", "FX:USDCAD", "inverse"],
      ["CHF", "FX:USDCHF", "inverse"],
      ["GBP", "FX:GBPUSD", "direct"],
      ["AUD", "FX:AUDUSD", "direct"],
      ["NZD", "FX:NZDUSD", "direct"],
    ];
    await Promise.all(
      pairs.map(async ([ccy, sym, kind]) => {
        try {
          const q = await getQuote(sym);
          if (q.price > 0) out[ccy] = kind === "inverse" ? 1 / q.price : q.price;
        } catch {
          /* keep the fallback rate */
        }
      }),
    );
    return out;
  });
}
