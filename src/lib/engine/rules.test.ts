import { describe, expect, it } from "vitest";
import { getInstrument } from "../market/instruments";
import {
  applyFill,
  applySlippage,
  computeFees,
  isValidQuantity,
  productsFor,
  settlementFees,
  slippageBps,
  toWalletRate,
  unrealizedPnl,
  type PositionState,
} from "./rules";

const RATES = { USD: 1, INR: 1 / 90, JPY: 1 / 150, CAD: 1 / 1.4, CHF: 1 / 0.8, GBP: 1.3, AUD: 0.65, NZD: 0.6 };
const f = (over: Partial<Parameters<typeof applyFill>[1]>) => ({
  side: "buy" as const,
  qty: 10,
  price: 100,
  fx: 1,
  product: "delivery" as const,
  leverage: 1,
  ...over,
});

describe("applyFill: delivery", () => {
  it("buy pays in full, no margin", () => {
    const r = applyFill(null, f({}));
    expect(r.cashDelta).toBe(-1000);
    expect(r.marginDelta).toBe(0);
    expect(r.position).toMatchObject({ quantity: 10, avgPrice: 100, avgFx: 1 });
  });
  it("averages price on a second buy", () => {
    const first = applyFill(null, f({})).position!;
    const r = applyFill(first, f({ qty: 10, price: 120 }));
    expect(r.position!.quantity).toBe(20);
    expect(r.position!.avgPrice).toBe(110);
  });
  it("partial sell returns proceeds and realizes profit", () => {
    const pos: PositionState = { quantity: 10, avgPrice: 100, avgFx: 1, marginBlocked: 0 };
    const r = applyFill(pos, f({ side: "sell", qty: 4, price: 130 }));
    expect(r.cashDelta).toBe(520);
    expect(r.realized).toBe(120);
    expect(r.position!.quantity).toBe(6);
  });
  it("full sell closes the position", () => {
    const pos: PositionState = { quantity: 10, avgPrice: 100, avgFx: 1, marginBlocked: 0 };
    const r = applyFill(pos, f({ side: "sell", qty: 10, price: 90 }));
    expect(r.position).toBeNull();
    expect(r.realized).toBe(-100);
    expect(r.cashDelta).toBe(900);
  });
});

describe("applyFill: margin", () => {
  const lev = 5;
  it("opening blocks notional / leverage and does not touch cash", () => {
    const r = applyFill(null, f({ product: "margin", leverage: lev }));
    expect(r.cashDelta).toBe(0);
    expect(r.marginDelta).toBe(200);
    expect(r.position!.marginBlocked).toBe(200);
  });
  it("short: profits when price falls", () => {
    const open = applyFill(null, f({ side: "sell", product: "margin", leverage: lev })).position!;
    expect(open.quantity).toBe(-10);
    const close = applyFill(open, f({ side: "buy", price: 90, product: "margin", leverage: lev }));
    expect(close.realized).toBe(100);
    expect(close.cashDelta).toBe(100);
    expect(close.position).toBeNull();
    expect(close.marginDelta).toBe(-200);
  });
  it("short: loses when price rises", () => {
    const open = applyFill(null, f({ side: "sell", product: "margin", leverage: lev })).position!;
    const close = applyFill(open, f({ side: "buy", price: 110, product: "margin", leverage: lev }));
    expect(close.realized).toBe(-100);
  });
  it("partial close releases margin proportionally", () => {
    const open = applyFill(null, f({ product: "margin", leverage: lev })).position!;
    const r = applyFill(open, f({ side: "sell", qty: 5, price: 100, product: "margin", leverage: lev }));
    expect(r.position!.quantity).toBe(5);
    expect(r.position!.marginBlocked).toBe(100);
    expect(r.marginDelta).toBe(-100);
  });
  it("flip: selling more than the long closes it and opens a short", () => {
    const open = applyFill(null, f({ product: "margin", leverage: lev })).position!;
    const r = applyFill(open, f({ side: "sell", qty: 15, price: 110, product: "margin", leverage: lev }));
    expect(r.closedQty).toBe(10);
    expect(r.openedQty).toBe(5);
    expect(r.realized).toBe(100);
    expect(r.position!.quantity).toBe(-5);
    expect(r.position!.avgPrice).toBe(110);
    expect(r.position!.marginBlocked).toBeCloseTo((5 * 110) / lev, 9);
  });
});

describe("currency handling", () => {
  it("INR wallet buying a USD stock converts at the entry rate and keeps FX gains", () => {
    const fxEntry = toWalletRate("USD", "INR", RATES); // 90
    expect(fxEntry).toBeCloseTo(90, 9);
    const open = applyFill(null, f({ qty: 2, price: 100, fx: 90 })).position!;
    expect(open.avgFx).toBe(90);
    // Same USD price, rupee weakens to 95: still a profit in INR.
    const close = applyFill(open, f({ side: "sell", qty: 2, price: 100, fx: 95 }));
    expect(close.realized).toBeCloseTo(2 * 100 * (95 - 90), 6);
  });
  it("USD wallet with an INR-quoted instrument", () => {
    const rate = toWalletRate("INR", "USD", RATES);
    expect(rate).toBeCloseTo(1 / 90, 9);
  });
  it("cost-weighted entry rate across two buys", () => {
    const a = applyFill(null, f({ qty: 1, price: 100, fx: 80 })).position!;
    const b = applyFill(a, f({ qty: 1, price: 100, fx: 100 })).position!;
    expect(b.avgFx).toBeCloseTo(90, 9);
    expect(unrealizedPnl(b, 100, 90)).toBeCloseTo(0, 9);
  });
});

describe("fees", () => {
  const rel = getInstrument("NSE:RELIANCE")!;
  const aapl = getInstrument("NASDAQ:AAPL")!;
  const btc = getInstrument("CRYPTO:BTCUSD")!;
  it("Indian delivery: no brokerage, STT on both sides", () => {
    const buy = computeFees(rel, "buy", "delivery", 100, 1000);
    expect(buy.brokerage).toBe(0);
    expect(buy.taxes).toBeGreaterThan(100000 * 0.001); // STT + stamp + gst etc
    const sell = computeFees(rel, "sell", "delivery", 100, 1000);
    expect(sell.taxes).toBeGreaterThan(100000 * 0.001);
  });
  it("Indian intraday: brokerage capped at 20, STT only on sell", () => {
    const big = computeFees(rel, "buy", "margin", 10000, 1000); // value 1e7
    expect(big.brokerage).toBe(20);
    const buy = computeFees(rel, "buy", "margin", 100, 1000);
    const sell = computeFees(rel, "sell", "margin", 100, 1000);
    expect(sell.taxes).toBeGreaterThan(buy.taxes);
  });
  it("US: no commission, fees only on sells", () => {
    expect(computeFees(aapl, "buy", "delivery", 10, 200).total).toBe(0);
    expect(computeFees(aapl, "sell", "delivery", 10, 200).total).toBeGreaterThan(0);
  });
  it("crypto: 0.1% each side", () => {
    expect(computeFees(btc, "buy", "delivery", 0.1, 90000).total).toBeCloseTo(9, 9);
  });
});

describe("slippage and quantity", () => {
  const rel = getInstrument("NSE:RELIANCE")!;
  it("buys fill higher, sells fill lower, bigger orders slip more", () => {
    const small = slippageBps(rel, 1_000);
    const big = slippageBps(rel, 5_000_000);
    expect(big).toBeGreaterThan(small);
    expect(applySlippage(100, "buy", small)).toBeGreaterThan(100);
    expect(applySlippage(100, "sell", small)).toBeLessThan(100);
  });
  it("forex crosses cost more to trade than the majors, by the stated multiple", () => {
    const major = slippageBps(getInstrument("FX:EURUSD")!, 1_000);
    const cross = slippageBps(getInstrument("FX:EURGBP")!, 1_000);
    expect(cross).toBeGreaterThan(major * 1.7);
    expect(cross).toBeLessThan(major * 1.8);
  });
  it("validates quantity steps", () => {
    expect(isValidQuantity(1, 1)).toBe(true);
    expect(isValidQuantity(1.5, 1)).toBe(false);
    expect(isValidQuantity(0.0003, 0.0001)).toBe(true);
    expect(isValidQuantity(0, 1)).toBe(false);
    expect(isValidQuantity(-2, 1)).toBe(false);
    expect(isValidQuantity(1000, 1000)).toBe(true);
    expect(isValidQuantity(1500, 1000)).toBe(false);
  });
});

describe("options and futures: fees, margin override and settlement", () => {
  const call = getInstrument("OPT~NSE:RELIANCE~20261229~C~1500")!;
  const fut = getInstrument("FUT~NSE:RELIANCE~20261229")!;
  const us = getInstrument("OPT~NASDAQ:AAPL~20261218~C~200")!;

  it("Indian options: flat brokerage, and securities transaction tax of 0.15% on the premium only when selling", () => {
    const buy = computeFees(call, "buy", "margin", 500, 40); // premium turnover 20,000
    const sell = computeFees(call, "sell", "margin", 500, 40);
    expect(buy.brokerage).toBe(20);
    expect(sell.taxes - buy.taxes).toBeCloseTo(20_000 * 0.0015 - 20_000 * 0.00003, 6); // STT replaces stamp duty
    expect(sell.total).toBeGreaterThan(buy.total);
  });
  it("Indian futures: STT of 0.05% on the sale, brokerage capped at 20", () => {
    const sell = computeFees(fut, "sell", "margin", 500, 1500); // 750,000 turnover
    const buy = computeFees(fut, "buy", "margin", 500, 1500);
    expect(sell.brokerage).toBe(20);
    expect(sell.taxes - buy.taxes).toBeCloseTo(750_000 * 0.0005 - 750_000 * 0.00002, 4);
  });
  it("US options: 65 cents a contract, regulatory fees only on sells", () => {
    expect(computeFees(us, "buy", "margin", 300, 5).total).toBeCloseTo(0.65 * 3, 6);
    const sell = computeFees(us, "sell", "margin", 300, 5);
    expect(sell.brokerage).toBeCloseTo(1.95, 6);
    expect(sell.taxes).toBeCloseTo(300 * 5 * 0.0000278 + 0.00279 * 3, 6);
  });
  it("a margin override replaces price over leverage when a position opens", () => {
    const f = applyFill(null, { side: "sell", qty: 500, price: 40, fx: 1, product: "margin", leverage: 1, marginPerUnit: 300 });
    expect(f.position?.marginBlocked).toBe(150_000);
    const plain = applyFill(null, { side: "buy", qty: 10, price: 100, fx: 1, product: "margin", leverage: 5 });
    expect(plain.position?.marginBlocked).toBe(200);
  });
  it("settlement charges nothing, except tax when a long Indian option is exercised in the money", () => {
    expect(settlementFees(call, "sell", 500, 60).total).toBeCloseTo(500 * 60 * 0.0015, 6);
    expect(settlementFees(call, "sell", 500, 0).total).toBe(0); // expired worthless
    expect(settlementFees(call, "buy", 500, 60).total).toBe(0); // a short is bought back for free
    expect(settlementFees(fut, "sell", 500, 1500).total).toBe(0);
    expect(settlementFees(us, "sell", 200, 12).total).toBe(0);
  });
  it("contracts use the margin product only, and cost more to trade than cash instruments of the same kind", () => {
    expect(productsFor(call)).toEqual(["margin"]);
    expect(productsFor(fut)).toEqual(["margin"]);
    expect(slippageBps(call, 100)).toBeGreaterThan(slippageBps(getInstrument("NSE:RELIANCE")!, 100) * 10);
  });
});
