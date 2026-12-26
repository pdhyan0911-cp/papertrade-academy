import type { Candle, Instrument, Interval } from "../types";
import { FeedSkip, fetchJson, type Provider, type Snapshot } from "./types";

/**
 * Twelve Data (https://twelvedata.com), used for US stocks, ETFs, forex and, if the plan allows, gold and silver.
 * It needs a free API key in TWELVEDATA_API_KEY and is off while that is empty.
 *
 * The free Basic plan allows 8 requests a minute and 800 a day. That is enough for a low-traffic demo,
 * not for a busy site, so this file spends credits carefully:
 *   - it never goes over 7 requests in a minute or 780 in a UTC day (counted per server instance),
 *   - the service layer caches its answers for minutes, not seconds,
 *   - a symbol the plan refuses is not asked for again for six hours.
 * Individual plans are for personal, non-commercial use. Read Twelve Data's terms before running a commercial site on it.
 */
const BASE = "https://api.twelvedata.com";

const TD_INTERVAL: Record<Interval, string> = {
  "1m": "1min",
  "5m": "5min",
  "15m": "15min",
  "30m": "30min",
  "1h": "1h",
  "4h": "4h",
  "1d": "1day",
  "1w": "1week",
};

const PER_MINUTE = 7;
const PER_DAY = 780;
const BLOCK_MS = 6 * 3600_000;

type Budget = { stamps: number[]; day: string; today: number; pausedUntil: number; blocked: Map<string, number> };
const g = globalThis as unknown as { __ptTwelve?: Budget };
const budget: Budget = (g.__ptTwelve ??= { stamps: [], day: "", today: 0, pausedUntil: 0, blocked: new Map() });

export function twelveConfigured(): boolean {
  return /^[A-Za-z0-9]{16,64}$/.test(process.env.TWELVEDATA_API_KEY ?? "");
}

/** Reserve one request, or throw FeedSkip when a limit says to wait. */
function takeCredit(now = Date.now()) {
  const day = new Date(now).toISOString().slice(0, 10);
  if (budget.day !== day) {
    budget.day = day;
    budget.today = 0;
  }
  if (budget.pausedUntil > now) throw new FeedSkip("Twelve Data: waiting after a rate limit reply");
  if (budget.today >= PER_DAY) throw new FeedSkip("Twelve Data: daily request budget used up");
  budget.stamps = budget.stamps.filter((t) => t > now - 60_000);
  if (budget.stamps.length >= PER_MINUTE) throw new FeedSkip("Twelve Data: per-minute request limit reached");
  budget.stamps.push(now);
  budget.today += 1;
}

/** Remove the key from any text before it can reach a log or the health page. */
function clean(text: string): string {
  const key = process.env.TWELVEDATA_API_KEY;
  const out = key ? text.split(key).join("[key]") : text;
  return out.slice(0, 140);
}

type TdBody = {
  status?: string;
  code?: number;
  message?: string;
  values?: Array<Record<string, string | undefined>>;
};

async function get(path: string, params: Record<string, string>, symbol: string): Promise<TdBody> {
  const until = budget.blocked.get(symbol);
  if (until && until > Date.now()) throw new FeedSkip(`Twelve Data: ${symbol} is not available on this plan`);
  takeCredit();

  const url = `${BASE}${path}?${new URLSearchParams(params).toString()}`;
  let body: TdBody;
  try {
    // The key travels in a header, so it is never part of a URL.
    body = (await fetchJson(url, 9000, { authorization: `apikey ${process.env.TWELVEDATA_API_KEY}` })) as TdBody;
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (/HTTP 429/.test(msg)) {
      budget.pausedUntil = Date.now() + 90_000;
      throw new FeedSkip("Twelve Data: rate limit reached, waiting");
    }
    throw new Error(clean(msg));
  }

  if (body && body.status === "error") {
    const code = Number(body.code);
    const text = clean(String(body.message ?? "error"));
    if (code === 429) {
      budget.pausedUntil = Date.now() + (/day/i.test(text) ? 600_000 : 90_000);
      throw new FeedSkip("Twelve Data: rate limit reached, waiting");
    }
    if (code === 401) throw new Error("Twelve Data: the API key was rejected. Check TWELVEDATA_API_KEY.");
    if (code === 400 || code === 403 || code === 404) {
      budget.blocked.set(symbol, Date.now() + BLOCK_MS);
      throw new FeedSkip(`Twelve Data: ${symbol} is not available (${text})`);
    }
    throw new Error(`Twelve Data: ${text}`);
  }
  return body;
}

/** "2026-12-24 15:55:00" (UTC, because we ask for timezone=UTC) or "2026-12-24". */
function parseTime(s: string | undefined): number {
  if (!s) return NaN;
  const iso = s.length <= 10 ? `${s}T00:00:00Z` : `${s.replace(" ", "T")}Z`;
  const ms = Date.parse(iso);
  return Number.isFinite(ms) ? ms / 1000 : NaN;
}

/** Twelve Data returns newest first with every number as a string. Return oldest first. */
export function parseValues(body: TdBody): Candle[] {
  const rows = body.values;
  if (!Array.isArray(rows) || rows.length === 0) throw new Error("Twelve Data: no data");
  const out: Candle[] = [];
  for (const r of rows) {
    const time = parseTime(r.datetime);
    const open = Number(r.open);
    const high = Number(r.high);
    const low = Number(r.low);
    const close = Number(r.close);
    if (![time, open, high, low, close].every(Number.isFinite)) continue;
    out.push({ time, open, high, low, close, volume: Number(r.volume) || 0 });
  }
  if (out.length === 0) throw new Error("Twelve Data: empty series");
  out.sort((a, b) => a.time - b.time);
  return out;
}

/**
 * Split a run of one-minute candles into the latest session and the close before it.
 * Only candles that are complete at endSec decide which day is "latest", so a new day that has not
 * become visible yet (because of the delay) does not replace the day still on screen.
 */
export function latestSession(all: Candle[], endSec: number): { session: Candle[]; prevClose: number } {
  const day = (t: number) => Math.floor(t / 86400);
  const visible = all.filter((c) => c.time + 60 <= endSec);
  const lastDay = day((visible.length ? visible : all)[(visible.length ? visible : all).length - 1].time);
  const session = all.filter((c) => day(c.time) === lastDay);
  const before = all.filter((c) => day(c.time) < lastDay);
  const prevClose = before.length ? before[before.length - 1].close : session[0].open;
  return { session, prevClose };
}

function symbolOf(inst: Instrument): string {
  const s = inst.provider.twelve;
  if (!s) throw new FeedSkip("Twelve Data: no symbol for " + inst.symbol);
  return s;
}

async function series(inst: Instrument, interval: Interval, size: number): Promise<Candle[]> {
  const symbol = symbolOf(inst);
  const body = await get(
    "/time_series",
    { symbol, interval: TD_INTERVAL[interval], outputsize: String(size), timezone: "UTC" },
    symbol,
  );
  return parseValues(body);
}

export const twelveProvider: Provider = {
  name: "twelvedata",
  supports: (inst: Instrument) => twelveConfigured() && !!inst.provider.twelve,

  async candles(inst, interval, limit) {
    const all = await series(inst, interval, Math.min(Math.max(limit, 50), 1000));
    return all.slice(-limit);
  },

  async snapshot(inst, endSec): Promise<Snapshot> {
    // 1,500 minutes covers the last session plus the one before it for stocks, and a full day for forex.
    const all = await series(inst, "1m", 1500);
    const { session, prevClose } = latestSession(all, endSec);
    return { minuteCandles: session, prevClose };
  },
};
