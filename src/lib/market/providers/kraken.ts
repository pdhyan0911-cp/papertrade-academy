import type { Candle, Instrument, Interval } from "../types";
import { fetchJson, type Provider, type Snapshot } from "./types";

/**
 * Kraken public market data. No key needed.
 * Docs: https://docs.kraken.com/api/docs/rest-api/get-ohlc-data
 * Each call returns up to 720 candles. Prices arrive as strings.
 */
const KRAKEN_INTERVAL: Record<Interval, number> = {
  "1m": 1,
  "5m": 5,
  "15m": 15,
  "30m": 30,
  "1h": 60,
  "4h": 240,
  "1d": 1440,
  "1w": 10080,
};

type KrakenResponse = {
  error?: string[];
  result?: Record<string, unknown>;
};

async function fetchOhlc(pair: string, interval: Interval): Promise<Candle[]> {
  const url = `https://api.kraken.com/0/public/OHLC?pair=${encodeURIComponent(pair)}&interval=${KRAKEN_INTERVAL[interval]}`;
  const json = (await fetchJson(url)) as KrakenResponse;
  if (json.error && json.error.length > 0) throw new Error(`Kraken: ${json.error.join(", ")}`);
  const result = json.result ?? {};
  const key = Object.keys(result).find((k) => k !== "last");
  const rows = key ? (result[key] as unknown[]) : undefined;
  if (!Array.isArray(rows)) throw new Error("Kraken: unexpected response shape");
  // Row: [time, open, high, low, close, vwap, volume, count]
  return rows.map((r) => {
    const a = r as Array<string | number>;
    return {
      time: Number(a[0]),
      open: Number(a[1]),
      high: Number(a[2]),
      low: Number(a[3]),
      close: Number(a[4]),
      volume: Number(a[6]),
    };
  });
}

export const krakenProvider: Provider = {
  name: "kraken",
  supports: (inst: Instrument) => inst.class === "crypto" && !!inst.provider.kraken,

  async candles(inst, interval, limit) {
    const all = await fetchOhlc(inst.provider.kraken!, interval);
    return all.slice(-limit);
  },

  async snapshot(inst, endSec): Promise<Snapshot> {
    const pair = inst.provider.kraken!;
    const [minutes, hours] = await Promise.all([fetchOhlc(pair, "1m"), fetchOhlc(pair, "1h")]);
    // "Previous close" for crypto is the price 24 hours before the delayed time.
    const target = endSec - 24 * 3600;
    let prev = hours[0]?.open ?? minutes[0]?.open ?? 0;
    for (const c of hours) {
      if (c.time <= target) prev = c.close;
      else break;
    }
    return { minuteCandles: minutes, prevClose: prev };
  },
};
