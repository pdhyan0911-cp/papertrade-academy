import { describe, expect, it } from "vitest";
import {
  OPTION_TICK,
  contractPrice,
  contractSymbol,
  contractTicker,
  deriveContractCandles,
  deriveContractQuote,
  expiryCloseMs,
  isMonthlyExpiry,
  isOpenableExpiry,
  listedExpiries,
  lotSize,
  marginPerUnit,
  modelVol,
  monthlyExpiry,
  onStrikeGrid,
  parseContractSymbol,
  settlementValue,
  strikeGrid,
  strikeWithinBand,
  theoreticalPrice,
} from "./derivatives";
import { getInstrument } from "./instruments";
import type { Candle, Quote } from "./types";

const REL = getInstrument("NSE:RELIANCE")!;
const NIFTY = getInstrument("INDEX:NIFTY50")!;
const AAPL = getInstrument("NASDAQ:AAPL")!;

describe("contract symbols", () => {
  it("round-trips options and futures", () => {
    const opt = { kind: "option", underlying: "NSE:RELIANCE", expiry: "20261229", right: "C", strike: 1500 } as const;
    expect(contractSymbol(opt)).toBe("OPT~NSE:RELIANCE~20261229~C~1500");
    expect(parseContractSymbol(contractSymbol(opt))).toEqual(opt);
    const fut = { kind: "future", underlying: "NSE:M&M", expiry: "20261229" } as const;
    expect(parseContractSymbol(contractSymbol(fut))).toEqual(fut);
    expect(parseContractSymbol("OPT~NASDAQ:AAPL~20270115~P~197.5")).toMatchObject({ strike: 197.5, right: "P" });
  });
  it("rejects anything that is not exactly the canonical form", () => {
    for (const bad of [
      "OPT~NSE:RELIANCE~20261229~C",
      "OPT~NSE:RELIANCE~20261229~X~1500",
      "OPT~NSE:RELIANCE~20261229~C~01500",
      "OPT~NSE:RELIANCE~20261229~C~1500.0",
      "OPT~NSE:RELIANCE~20261229~C~1500.123",
      "OPT~NSE:RELIANCE~20261229~C~-5",
      "OPT~NSE:RELIANCE~20261229~C~0",
      "OPT~NSE:RELIANCE~20261229~C~1e3",
      "OPT~NSE:RELIANCE~20261331~C~1500",
      "OPT~NSE:RELIANCE~2026-12-29~C~1500",
      "FUT~NSE:RELIANCE",
      "FUT~~20261229",
      "FUT~NSE:RELIANCE~20261229~C~1500",
      "XYZ~NSE:RELIANCE~20261229",
      "OPT~" + "A".repeat(100) + "~20261229~C~1500",
    ])
      expect(parseContractSymbol(bad), bad).toBeNull();
  });
});

describe("getInstrument for contracts", () => {
  it("builds a tradable instrument from a valid symbol", () => {
    const c = getInstrument("OPT~NSE:RELIANCE~20261229~C~1500")!;
    expect(c.class).toBe("option");
    expect(c.exchange).toBe("NSE-FO");
    expect(c.quoteCurrency).toBe("INR");
    expect(c.tradable).toBe(true);
    expect(c.qtyStep).toBe(c.derivative!.lot);
    expect(c.ticker).toBe("RELIANCE 29 Dec 2026 1500 CE");
    const f = getInstrument("FUT~INDEX:NIFTY50~20261229")!;
    expect(f.class).toBe("future");
    expect(f.ticker).toBe("NIFTY50 29 Dec 2026 FUT");
    const us = getInstrument("OPT~NASDAQ:AAPL~20270115~P~200")!;
    expect(us.exchange).toBe("NASDAQ");
    expect(us.derivative!.lot).toBe(100);
    expect(us.ticker).toBe("AAPL 15 Jan 2027 200 Put");
  });
  it("refuses contracts that cannot exist", () => {
    expect(getInstrument("OPT~NSE:NOSUCH~20261229~C~100")).toBeUndefined();
    expect(getInstrument("OPT~INDEX:SPX~20270115~C~6800")).toBeUndefined(); // no index options on the US index itself
    expect(getInstrument("OPT~INDEX:SENSEX~20261229~C~80000")).toBeUndefined();
    expect(getInstrument("OPT~COMEX:GOLD~20261229~C~4200")).toBeUndefined();
    expect(getInstrument("FUT~NASDAQ:AAPL~20270115")).toBeUndefined(); // US underlyings have options only
    expect(getInstrument("OPT~NSE:RELIANCE~20261230~C~1500")).toBeUndefined(); // not the monthly expiry
    expect(getInstrument("OPT~NSE:RELIANCE~20261229~C~1505")).toBeUndefined(); // off the strike grid
    expect(getInstrument("OPT~NSE:RELIANCE~20261229~C~1500.5")).toBeUndefined();
  });
  it("contracts are never in the searchable catalog", async () => {
    const { INSTRUMENTS } = await import("./instruments");
    expect(INSTRUMENTS.some((i) => i.symbol.includes("~"))).toBe(false);
  });
});

describe("monthly expiries", () => {
  it("India: last Tuesday of the month, earlier when it is a trading holiday", () => {
    expect(monthlyExpiry("IN", 2026, 12)).toBe("20261229");
    expect(monthlyExpiry("IN", 2026, 8)).toBe("20260825");
    expect(monthlyExpiry("IN", 2026, 3)).toBe("20260330"); // Tuesday 31 March is an NSE holiday
    expect(monthlyExpiry("IN", 2026, 11)).toBe("20261123"); // Tuesday 24 November is an NSE holiday
  });
  it("US: third Friday of the month, Thursday when that Friday is a market holiday", () => {
    expect(monthlyExpiry("US", 2026, 12)).toBe("20261218");
    expect(monthlyExpiry("US", 2027, 1)).toBe("20270115");
    expect(monthlyExpiry("US", 2026, 6)).toBe("20260618"); // Friday 19 June is Juneteenth
  });
  it("is only listed on its own date", () => {
    expect(isMonthlyExpiry("IN", "20261229")).toBe(true);
    expect(isMonthlyExpiry("IN", "20261228")).toBe(false);
    expect(isMonthlyExpiry("US", "20261218")).toBe(true);
    expect(isMonthlyExpiry("US", "20261219")).toBe(false);
    expect(isMonthlyExpiry("US", "20261399")).toBe(false);
  });
  it("lists the next four that have not closed, and says when the holiday list does not cover the year", () => {
    const now = new Date("2026-12-19T05:00:00Z");
    expect(listedExpiries("IN", now).map((e) => e.expiry)).toEqual(["20261229", "20270126", "20270223", "20270330"]);
    expect(listedExpiries("IN", now).map((e) => e.dateKnown)).toEqual([true, false, false, false]); // NSE had not published 2027
    expect(listedExpiries("US", now).map((e) => e.expiry)).toEqual(["20270115", "20270219", "20270319", "20270416"]);
    expect(listedExpiries("US", now).every((e) => e.dateKnown)).toBe(true);
  });
  it("an expiry stops being listed once its cash market closes", () => {
    expect(listedExpiries("IN", new Date("2026-12-29T09:59:00Z"))[0].expiry).toBe("20261229");
    expect(listedExpiries("IN", new Date("2026-12-29T10:00:00Z"))[0].expiry).toBe("20270126");
    expect(isOpenableExpiry("IN", "20261229", new Date("2026-12-29T10:01:00Z"))).toBe(false);
    expect(isOpenableExpiry("IN", "20261229", new Date("2026-12-01T00:00:00Z"))).toBe(true);
    expect(isOpenableExpiry("IN", "20271228", new Date("2026-12-01T00:00:00Z"))).toBe(false); // too far out
  });
  it("close times: 15:30 IST, and 16:00 New York time through daylight saving", () => {
    expect(new Date(expiryCloseMs("IN", "20261229")).toISOString()).toBe("2026-12-29T10:00:00.000Z");
    expect(new Date(expiryCloseMs("US", "20261218")).toISOString()).toBe("2026-12-18T21:00:00.000Z"); // EST
    expect(new Date(expiryCloseMs("US", "20260618")).toISOString()).toBe("2026-06-18T20:00:00.000Z"); // EDT
  });
});

describe("lots and strikes", () => {
  it("illustrative lots follow a target contract value", () => {
    expect(lotSize(REL, "IN")).toBe(500); // about 10 lakh rupees at 1,450
    expect(lotSize(NIFTY, "IN")).toBe(50);
    expect(lotSize(AAPL, "US")).toBe(100);
    for (const sym of ["NSE:TCS", "NSE:SBIN", "NSE:MARUTI", "NSE:BAJFINANCE", "INDEX:BANKNIFTY"]) {
      const i = getInstrument(sym)!;
      const lot = lotSize(i, "IN");
      expect(Number.isInteger(lot) && lot >= 1, sym).toBe(true);
      const value = lot * i.demoBase;
      expect(value / (i.class === "index" ? 1_500_000 : 1_000_000), sym).toBeGreaterThan(0.4);
      expect(value / (i.class === "index" ? 1_500_000 : 1_000_000), sym).toBeLessThan(2.5);
    }
  });
  it("strike grid is fixed per underlying and centred on the price", () => {
    const g = strikeGrid(REL, 1463, 3);
    expect(g).toEqual([1430, 1440, 1450, 1460, 1470, 1480, 1490]);
    expect(g.every((k) => onStrikeGrid(REL, k))).toBe(true);
    expect(onStrikeGrid(REL, 1455)).toBe(false);
    expect(strikeGrid(REL, 1463, 2)).toEqual(strikeGrid(REL, 1463, 2));
  });
  it("a strike more than half the price away is outside the band", () => {
    expect(strikeWithinBand(1500, 1450)).toBe(true);
    expect(strikeWithinBand(2200, 1450)).toBe(false);
    expect(strikeWithinBand(700, 1450)).toBe(false);
  });
});

describe("pricing", () => {
  const callRef = { kind: "option", underlying: "NSE:RELIANCE", expiry: "20261229", right: "C", strike: 1500 } as const;
  const putRef = { ...callRef, right: "P" } as const;
  const futRef = { kind: "future", underlying: "NSE:RELIANCE", expiry: "20261229" } as const;
  const t0 = Date.parse("2026-12-01T06:00:00Z");

  it("option prices obey put-call parity and move the right way", () => {
    const S = 1450;
    const years = (expiryCloseMs("IN", "20261229") - t0) / (365 * 86_400_000);
    const c = theoreticalPrice(callRef, S, years, 0.28, 0.065);
    const p = theoreticalPrice(putRef, S, years, 0.28, 0.065);
    expect(c - p).toBeCloseTo(S - 1500 * Math.exp(-0.065 * years), 6);
    expect(contractPrice(callRef, REL, "IN", 1500, t0)).toBeGreaterThan(contractPrice(callRef, REL, "IN", 1450, t0));
    expect(contractPrice(putRef, REL, "IN", 1400, t0)).toBeGreaterThan(contractPrice(putRef, REL, "IN", 1450, t0));
  });
  it("time value decays toward the intrinsic value", () => {
    const early = contractPrice(callRef, REL, "IN", 1500, t0);
    const late = contractPrice(callRef, REL, "IN", 1500, expiryCloseMs("IN", "20261229") - 3_600_000);
    expect(early).toBeGreaterThan(late);
    expect(contractPrice(callRef, REL, "IN", 1560, expiryCloseMs("IN", "20261229"))).toBeCloseTo(60, 6);
    // A worthless option still quotes one tick; settlement itself uses settlementValue, which is exactly 0.
    expect(contractPrice(putRef, REL, "IN", 1560, expiryCloseMs("IN", "20261229"))).toBe(OPTION_TICK.IN);
    expect(settlementValue(putRef, 1560)).toBe(0);
  });
  it("option prices move in whole ticks and never drop below one tick", () => {
    const far = contractPrice(callRef, REL, "IN", 800, t0);
    expect(far).toBe(0.05);
    for (const spot of [1403, 1457.3, 1500, 1512.9]) {
      const px = contractPrice(callRef, REL, "IN", spot, t0);
      expect(Math.abs(px / 0.05 - Math.round(px / 0.05))).toBeLessThan(1e-9);
      expect(px).toBeGreaterThanOrEqual(0.05);
    }
    expect(OPTION_TICK.US).toBe(0.01);
  });
  it("a future trades above spot by the cost of carry and meets spot at expiry", () => {
    const f = contractPrice(futRef, REL, "IN", 1450, t0);
    expect(f).toBeGreaterThan(1450);
    expect(f / 1450 - 1).toBeLessThan(0.01);
    expect(contractPrice(futRef, REL, "IN", 1450, expiryCloseMs("IN", "20261229"))).toBeCloseTo(1450, 9);
  });
  it("uses one volatility per kind of underlying", () => {
    expect(modelVol(NIFTY)).toBe(0.16);
    expect(modelVol(getInstrument("NYSE:SPY")!)).toBe(0.16);
    expect(modelVol(REL)).toBe(0.28);
    expect(modelVol(AAPL)).toBe(0.3);
  });
  it("settles futures at the closing price and options at their intrinsic value", () => {
    expect(settlementValue(futRef, 1480)).toBe(1480);
    expect(settlementValue(callRef, 1560)).toBe(60);
    expect(settlementValue(callRef, 1400)).toBe(0);
    expect(settlementValue(putRef, 1400)).toBe(100);
    expect(settlementValue(putRef, 1600)).toBe(0);
  });
});

describe("contract quotes and candles are modelled from the underlying", () => {
  const callRef = { kind: "option", underlying: "NSE:RELIANCE", expiry: "20261229", right: "C", strike: 1500 } as const;
  const putRef = { ...callRef, right: "P" } as const;
  const asOf = Date.parse("2026-12-10T08:00:00Z") / 1000;
  const uq: Quote = {
    symbol: "NSE:RELIANCE", price: 1480, prevClose: 1460, change: 20, changePct: 1.37, dayHigh: 1490, dayLow: 1455, dayOpen: 1462,
    volume: 1000, asOf, delayMin: 15, source: "demo", currency: "INR", marketOpen: true,
  };
  it("a call's range follows the underlying's range, and a put's is reversed", () => {
    const c = deriveContractQuote("S", callRef, REL, "IN", uq, true);
    const p = deriveContractQuote("S", putRef, REL, "IN", uq, true);
    expect(c.underlyingPrice).toBe(1480);
    expect(c.dayHigh).toBeCloseTo(contractPrice(callRef, REL, "IN", 1490, asOf * 1000), 9);
    expect(c.dayLow).toBeCloseTo(contractPrice(callRef, REL, "IN", 1455, asOf * 1000), 9);
    expect(p.dayHigh).toBeCloseTo(contractPrice(putRef, REL, "IN", 1455, asOf * 1000), 9);
    expect(p.dayLow).toBeCloseTo(contractPrice(putRef, REL, "IN", 1490, asOf * 1000), 9);
    for (const q of [c, p]) {
      expect(q.dayHigh).toBeGreaterThanOrEqual(q.price);
      expect(q.dayLow).toBeLessThanOrEqual(q.price);
      expect(q.change).toBeCloseTo(q.price - q.prevClose, 9);
      expect(q.source).toBe("demo");
      expect(q.delayMin).toBe(15);
      expect(q.currency).toBe("INR");
    }
    expect(c.change).toBeGreaterThan(0); // the underlying rose, so the call rose
    expect(p.change).toBeLessThan(0);
  });
  it("candles keep high at or above open and close, low at or below", () => {
    const base = Date.parse("2026-12-10T04:00:00Z") / 1000;
    const candles: Candle[] = Array.from({ length: 30 }, (_, i) => {
      const o = 1470 + Math.sin(i) * 6;
      const c = 1470 + Math.sin(i + 1) * 6;
      return { time: base + i * 60, open: o, high: Math.max(o, c) + 1.5, low: Math.min(o, c) - 1.5, close: c, volume: 10 };
    });
    for (const ref of [callRef, putRef]) {
      const out = deriveContractCandles(ref, REL, "IN", candles);
      expect(out).toHaveLength(30);
      for (const c of out) {
        expect(c.high).toBeGreaterThanOrEqual(Math.max(c.open, c.close) - 1e-9);
        expect(c.low).toBeLessThanOrEqual(Math.min(c.open, c.close) + 1e-9);
      }
    }
  });
});

describe("margin", () => {
  const call = { kind: "option", underlying: "NSE:RELIANCE", expiry: "20261229", right: "C", strike: 1500 } as const;
  const put = { ...call, right: "P" } as const;
  const fut = { kind: "future", underlying: "NSE:RELIANCE", expiry: "20261229" } as const;
  it("a bought option blocks its premium", () => {
    expect(marginPerUnit(call, REL, "buy", 35, 1450)).toBe(35);
  });
  it("a sold option blocks 20% of the underlying less the out-of-the-money amount, never below 10%", () => {
    expect(marginPerUnit(call, REL, "sell", 35, 1450)).toBeCloseTo(0.2 * 1450 - 50, 9); // 240
    expect(marginPerUnit(call, REL, "sell", 2, 1000)).toBeCloseTo(0.1 * 1000, 9); // far out of the money: the 10% floor
    expect(marginPerUnit(put, REL, "sell", 90, 1450)).toBeCloseTo(0.2 * 1450, 9); // in the money: no deduction
    expect(marginPerUnit(put, REL, "sell", 20, 1600)).toBeCloseTo(0.2 * 1600 - 100, 9);
  });
  it("futures block 12% of an index and 18% of a stock", () => {
    expect(marginPerUnit(fut, REL, "buy", 1460, 1450)).toBeCloseTo(1460 * 0.18, 9);
    expect(marginPerUnit({ ...fut, underlying: "INDEX:NIFTY50" }, NIFTY, "sell", 24600, 24500)).toBeCloseTo(24600 * 0.12, 9);
  });
});

describe("names", () => {
  it("formats tickers for each market", () => {
    expect(contractTicker({ kind: "option", underlying: "NSE:TCS", expiry: "20270126", right: "P", strike: 3200 }, getInstrument("NSE:TCS")!, "IN")).toBe("TCS 26 Jan 2027 3200 PE");
  });
});
