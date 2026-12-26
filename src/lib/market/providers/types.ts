import type { Candle, DataSource, Instrument, Interval } from "../types";

export interface Snapshot {
  /** Recent one-minute candles for the latest session (oldest first). */
  minuteCandles: Candle[];
  prevClose: number;
}

export interface Provider {
  name: DataSource;
  supports(inst: Instrument): boolean;
  /** Candles oldest to newest. May include a still-forming last candle. */
  candles(inst: Instrument, interval: Interval, limit: number, endSec: number): Promise<Candle[]>;
  snapshot(inst: Instrument, endSec: number): Promise<Snapshot>;
}

export async function fetchJson(url: string, timeoutMs = 6000, headers: Record<string, string> = {}): Promise<unknown> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(url, {
      signal: ctrl.signal,
      headers: { accept: "application/json", ...headers },
      cache: "no-store",
    });
    if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/**
 * A provider declined this request for a reason that is not a fault of the provider:
 * a rate limit, a spent daily budget, or a symbol the plan does not cover.
 * The service moves on to the next provider without counting it against the provider's health.
 */
export class FeedSkip extends Error {
  constructor(message: string) {
    super(message);
    this.name = "FeedSkip";
  }
}
