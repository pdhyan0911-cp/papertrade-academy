import { describe, expect, it } from "vitest";
import { getInstrument } from "./market/instruments";
import type { Quote } from "./market/types";
import { groupForHeatmap, heatStrength, rangePosition, screen, type ScreenRow } from "./screener";

const q = (changePct: number, extra: Partial<Quote> = {}): Quote =>
  ({ symbol: "x", price: 100, prevClose: 100, change: changePct, changePct, dayHigh: 110, dayLow: 90, dayOpen: 100, volume: 1, asOf: 0, delayMin: 15, source: "demo", currency: "USD", marketOpen: true, ...extra }) as Quote;
const row = (symbol: string, pct: number | null): ScreenRow => ({ inst: getInstrument(symbol)!, quote: pct === null ? null : q(pct) });

const rows = [row("NASDAQ:AAPL", 1.5), row("NASDAQ:MSFT", -2.5), row("NSE:RELIANCE", 4), row("NSE:TCS", null), row("CRYPTO:BTCUSD", -0.2), row("NSE:INFY", 0)];

describe("screen", () => {
  it("sorts gainers high to low with unpriced rows last", () => {
    expect(screen(rows, { sort: "gainers" }).map((r) => r.inst.ticker)).toEqual(["RELIANCE", "AAPL", "INFY", "BTC/USD", "MSFT", "TCS"]);
  });
  it("sorts losers low to high with unpriced rows last", () => {
    expect(screen(rows, { sort: "losers" }).map((r) => r.inst.ticker)).toEqual(["MSFT", "BTC/USD", "INFY", "AAPL", "RELIANCE", "TCS"]);
  });
  it("sorts by name", () => {
    const names = screen(rows, { sort: "name" }).map((r) => r.inst.ticker);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b)));
  });
  it("filters by asset class", () => {
    expect(screen(rows, { cls: "equity_in", sort: "name" }).map((r) => r.inst.ticker)).toEqual(["INFY", "RELIANCE", "TCS"]);
  });
  it("filters by text on ticker or name, ignoring case and spaces at the ends", () => {
    expect(screen(rows, { text: "  reliance ", sort: "name" })).toHaveLength(1);
    expect(screen(rows, { text: "microsoft", sort: "name" }).map((r) => r.inst.ticker)).toEqual(["MSFT"]);
    expect(screen(rows, { text: "zzz", sort: "name" })).toEqual([]);
  });
  it("keeps only large moves in either direction and drops unpriced rows when a minimum is set", () => {
    expect(screen(rows, { minMovePct: 2, sort: "gainers" }).map((r) => r.inst.ticker)).toEqual(["RELIANCE", "MSFT"]);
    expect(screen(rows, { minMovePct: 0, sort: "name" })).toHaveLength(rows.length);
  });
  it("does not change the input array", () => {
    const copy = [...rows];
    screen(rows, { sort: "gainers" });
    expect(rows).toEqual(copy);
  });
});

describe("groupForHeatmap", () => {
  it("groups stocks by sector and other markets by class", () => {
    const g = groupForHeatmap(rows);
    const keys = g.map((x) => x.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys).toContain("crypto");
    const total = g.reduce((s, x) => s + x.rows.length, 0);
    expect(total).toBe(rows.length);
    // markets come in a fixed order and sectors alphabetically, whatever the order of the input
    const classes = g.map((x) => x.rows[0].inst.class);
    expect(classes).toEqual([...classes].sort((a, b) => ["equity_in", "equity_us", "crypto", "forex", "commodity", "index"].indexOf(a) - ["equity_in", "equity_us", "crypto", "forex", "commodity", "index"].indexOf(b)));
    expect(groupForHeatmap([...rows].reverse()).map((x) => x.key)).toEqual(keys);
    const reliance = g.find((x) => x.rows.some((r) => r.inst.ticker === "RELIANCE"))!;
    expect(reliance.label).toMatch(/^Indian stocks/);
  });
});

describe("rangePosition", () => {
  it("is 0 at the low, 1 at the high and 0.5 in the middle", () => {
    expect(rangePosition({ price: 90, dayLow: 90, dayHigh: 110 })).toBe(0);
    expect(rangePosition({ price: 110, dayLow: 90, dayHigh: 110 })).toBe(1);
    expect(rangePosition({ price: 100, dayLow: 90, dayHigh: 110 })).toBe(0.5);
  });
  it("clamps a price outside the range and gives null for a flat or broken range", () => {
    expect(rangePosition({ price: 200, dayLow: 90, dayHigh: 110 })).toBe(1);
    expect(rangePosition({ price: 1, dayLow: 90, dayHigh: 110 })).toBe(0);
    expect(rangePosition({ price: 100, dayLow: 100, dayHigh: 100 })).toBeNull();
    expect(rangePosition({ price: 100, dayLow: NaN, dayHigh: 100 })).toBeNull();
  });
});

describe("heatStrength", () => {
  it("is zero for no move, grows with the move, and stops growing at 5%", () => {
    expect(heatStrength(0)).toBe(0);
    expect(heatStrength(NaN)).toBe(0);
    expect(heatStrength(1)).toBeLessThan(heatStrength(3));
    expect(heatStrength(5)).toBeCloseTo(heatStrength(25), 10);
    expect(heatStrength(-3)).toBe(heatStrength(3));
    expect(heatStrength(5)).toBeLessThanOrEqual(0.6);
  });
});
