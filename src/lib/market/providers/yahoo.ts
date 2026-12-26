import type { Candle, Instrument, Interval } from "../types";
import { fetchJson, type Provider, type Snapshot } from "./types";

/**
 * Yahoo Finance chart endpoint (unofficial, no key).
 * Used for NSE and US stocks, forex, commodity futures and indices.
 * NSE data on this endpoint is already about 15 minutes behind the exchange.
 *
 * Caveats: this is not an official API. It can change, rate limit or block
 * without notice, and its terms are meant for personal use. Swap this file
 * for a licensed provider (for example Twelve Data or Polygon) before any
 * commercial launch. The service layer falls back to labelled demo data
 * if this provider fails.
 */
const UA =
  "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36";

const PLAN: Record<Interval, { interval: string; range: string; aggregateTo?: number }> = {
  "1m": { interval: "1m", range: "5d" },
  "5m": { interval: "5m", range: "1mo" },
  "15m": { interval: "15m", range: "1mo" },
  "30m": { interval: "30m", range: "1mo" },
  "1h": { interval: "60m", range: "6mo" },
  "4h": { interval: "60m", range: "1y", aggregateTo: 14400 },
  "1d": { interval: "1d", range: "2y" },
  "1w": { interval: "1wk", range: "10y" },
};

type YahooChart = {
  chart?: {
    result?: Array<{
      meta?: { chartPreviousClose?: number; previousClose?: number; regularMarketPrice?: number };
      timestamp?: number[];
      indicators?: {
        quote?: Array<{
          open?: Array<number | null>;
          high?: Array<number | null>;
          low?: Array<number | null>;
          close?: Array<number | null>;
          volume?: Array<number | null>;
        }>;
      };
    }>;
    error?: { description?: string } | null;
  };
};

async function fetchChart(symbol: string, interval: string, range: string) {
  const path = `/v8/finance/chart/${encodeURIComponent(symbol)}?interval=${interval}&range=${range}&includePrePost=false`;
  // Yahoo rate limits per address. If one host refuses, the other often answers.
  let json: YahooChart | undefined;
  let lastErr: unknown;
  for (const host of ["query1", "query2"]) {
    try {
      json = (await fetchJson(`https://${host}.finance.yahoo.com${path}`, 7000, {
        "user-agent": UA,
        "accept-language": "en-US,en;q=0.9",
      })) as YahooChart;
      break;
    } catch (err) {
      lastErr = err;
    }
  }
  if (!json) throw lastErr instanceof Error ? lastErr : new Error("Yahoo: request failed");
  if (json.chart?.error) throw new Error(`Yahoo: ${json.chart.error.description ?? "error"}`);
  const result = json.chart?.result?.[0];
  if (!result || !result.timestamp || !result.indicators?.quote?.[0]) {
    throw new Error("Yahoo: no data for " + symbol);
  }
  const q = result.indicators.quote[0];
  const candles: Candle[] = [];
  result.timestamp.forEach((t, i) => {
    const o = q.open?.[i];
    const h = q.high?.[i];
    const l = q.low?.[i];
    const c = q.close?.[i];
    if (o == null || h == null || l == null || c == null) return; // gaps arrive as nulls
    candles.push({ time: t, open: o, high: h, low: l, close: c, volume: q.volume?.[i] ?? 0 });
  });
  if (candles.length === 0) throw new Error("Yahoo: empty series for " + symbol);
  return { candles, meta: result.meta ?? {} };
}

function aggregate(candles: Candle[], bucketSec: number): Candle[] {
  const out: Candle[] = [];
  for (const c of candles) {
    const t = Math.floor(c.time / bucketSec) * bucketSec;
    const last = out[out.length - 1];
    if (last && last.time === t) {
      last.high = Math.max(last.high, c.high);
      last.low = Math.min(last.low, c.low);
      last.close = c.close;
      last.volume += c.volume;
    } else {
      out.push({ ...c, time: t });
    }
  }
  return out;
}

export const yahooProvider: Provider = {
  name: "yahoo",
  supports: (inst: Instrument) => !!inst.provider.yahoo,

  async candles(inst, interval, limit) {
    const plan = PLAN[interval];
    const { candles } = await fetchChart(inst.provider.yahoo!, plan.interval, plan.range);
    const series = plan.aggregateTo ? aggregate(candles, plan.aggregateTo) : candles;
    return series.slice(-limit);
  },

  async snapshot(inst): Promise<Snapshot> {
    const { candles, meta } = await fetchChart(inst.provider.yahoo!, "1m", "1d");
    const prev = meta.chartPreviousClose ?? meta.previousClose ?? candles[0].open;
    return { minuteCandles: candles, prevClose: prev };
  },
};
