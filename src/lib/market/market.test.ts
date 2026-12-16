import { describe, expect, it } from "vitest";
import { INSTRUMENTS, getInstrument, searchInstruments } from "./instruments";
import { marketStatusForExchange } from "./hours";
import { getCandles, getQuote, getQuotes } from "./service";
import { INTERVAL_SECONDS, type Interval } from "./types";

describe("catalog", () => {
  it("has unique symbols and slugs", () => {
    expect(new Set(INSTRUMENTS.map((i) => i.symbol)).size).toBe(INSTRUMENTS.length);
    expect(new Set(INSTRUMENTS.map((i) => i.slug)).size).toBe(INSTRUMENTS.length);
  });
  it("searches by ticker and name", () => {
    expect(searchInstruments("reliance")[0].symbol).toBe("NSE:RELIANCE");
    expect(searchInstruments("bitcoin")[0].symbol).toBe("CRYPTO:BTCUSD");
    expect(searchInstruments("eurusd")[0].symbol).toBe("FX:EURUSD");
  });
});

describe("market hours", () => {
  it("NSE opens 09:15 IST on weekdays and closes 15:30", () => {
    // Wed 2026-12-09 03:45 UTC = 09:15 IST
    expect(marketStatusForExchange("NSE", new Date("2026-12-09T03:44:00Z")).open).toBe(false);
    expect(marketStatusForExchange("NSE", new Date("2026-12-09T03:45:00Z")).open).toBe(true);
    expect(marketStatusForExchange("NSE", new Date("2026-12-09T09:59:00Z")).open).toBe(true);
    expect(marketStatusForExchange("NSE", new Date("2026-12-09T10:00:00Z")).open).toBe(false);
  });
  it("NSE is closed on weekends, crypto never closes", () => {
    expect(marketStatusForExchange("NSE", new Date("2026-12-12T06:00:00Z")).state).toBe("weekend");
    expect(marketStatusForExchange("CRYPTO", new Date("2026-12-12T06:00:00Z")).open).toBe(true);
  });
  it("US market follows New York time (EST in December)", () => {
    // 14:30 UTC = 09:30 EST
    expect(marketStatusForExchange("NASDAQ", new Date("2026-12-09T14:29:00Z")).open).toBe(false);
    expect(marketStatusForExchange("NASDAQ", new Date("2026-12-09T14:30:00Z")).open).toBe(true);
    expect(marketStatusForExchange("NASDAQ", new Date("2026-12-09T21:00:00Z")).open).toBe(false);
  });
  it("forex closes Friday 17:00 ET and reopens Sunday 17:00 ET", () => {
    expect(marketStatusForExchange("FX", new Date("2026-12-11T21:59:00Z")).open).toBe(true); // Fri 16:59 ET
    expect(marketStatusForExchange("FX", new Date("2026-12-11T22:00:00Z")).open).toBe(false); // Fri 17:00 ET
    expect(marketStatusForExchange("FX", new Date("2026-12-13T21:59:00Z")).open).toBe(false); // Sun 16:59 ET
    expect(marketStatusForExchange("FX", new Date("2026-12-13T22:00:00Z")).open).toBe(true); // Sun 17:00 ET
  });
});

describe("demo data", () => {
  const intervals: Interval[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"];

  for (const symbol of ["NSE:RELIANCE", "NASDAQ:AAPL", "CRYPTO:BTCUSD", "FX:EURUSD", "COMEX:GOLD", "INDEX:NIFTY50"]) {
    it(`${symbol}: valid, ordered, delayed candles on every interval`, async () => {
      const inst = getInstrument(symbol)!;
      const delay = inst.class === "crypto" ? 2 : 15;
      for (const interval of intervals) {
        const res = await getCandles(symbol, interval, 200);
        expect(res.source).toBe("demo");
        expect(res.candles.length).toBeGreaterThan(20);
        let prev = 0;
        for (const c of res.candles) {
          expect(c.time).toBeGreaterThan(prev);
          prev = c.time;
          expect(Number.isFinite(c.open + c.high + c.low + c.close)).toBe(true);
          expect(c.high + 1e-9).toBeGreaterThanOrEqual(Math.max(c.open, c.close));
          expect(c.low - 1e-9).toBeLessThanOrEqual(Math.min(c.open, c.close));
        }
        // Nothing newer than the delayed time is ever returned.
        const cutoff = Math.floor(Date.now() / 1000) - delay * 60;
        expect(res.candles[res.candles.length - 1].time).toBeLessThanOrEqual(cutoff);
        expect(INTERVAL_SECONDS[interval]).toBeGreaterThan(0);
      }
    });
  }

  it("quotes are consistent and flagged as delayed demo data", async () => {
    const q = await getQuote("NSE:TCS");
    expect(q.source).toBe("demo");
    expect(q.delayMin).toBe(15);
    expect(q.price).toBeGreaterThan(0);
    expect(q.dayHigh).toBeGreaterThanOrEqual(q.price - 1e-9);
    expect(q.dayLow).toBeLessThanOrEqual(q.price + 1e-9);
    expect(q.change).toBeCloseTo(q.price - q.prevClose, 6);
    const btc = await getQuote("CRYPTO:BTCUSD");
    expect(btc.delayMin).toBe(2);
    expect(btc.marketOpen).toBe(true);
  });

  it("batch quotes skip unknown symbols without failing", async () => {
    const out = await getQuotes(["NSE:INFY", "NOPE:NOPE", "FX:USDINR"]);
    expect(Object.keys(out).sort()).toEqual(["FX:USDINR", "NSE:INFY"]);
  });
});
