import { describe, expect, it } from "vitest";
import { computeAnalytics, type EquityPoint } from "./analytics";
import type { TradeRow } from "./types";

let n = 0;
const trade = (symbol: string, realizedPnl: number, fees = 0, minute = n++): TradeRow => ({
  id: `t${minute}`,
  orderId: null,
  symbol,
  side: realizedPnl === 0 ? "buy" : "sell",
  product: "delivery",
  quantity: 1,
  price: 100,
  fees,
  realizedPnl,
  note: null,
  executedAt: new Date(Date.UTC(2026, 11, 1, 10, minute)).toISOString(),
});

describe("computeAnalytics", () => {
  it("is all empty or null with no trades", () => {
    const a = computeAnalytics([], []);
    expect(a.fills).toBe(0);
    expect(a.closed).toBe(0);
    expect(a.winRate).toBeNull();
    expect(a.profitFactor).toBeNull();
    expect(a.expectancy).toBeNull();
    expect(a.maxDrawdownPct).toBeNull();
    expect(a.curve).toEqual([]);
  });

  it("matches a hand-worked example", () => {
    // opening fills (P&L 0) pay fees; closing fills realise +100, -40, +60, -20, +30 with fees of 2 each
    const trades = [
      trade("NASDAQ:AAPL", 0, 1),
      trade("NASDAQ:AAPL", 100, 2),
      trade("NASDAQ:AAPL", 0, 1),
      trade("NASDAQ:AAPL", -40, 2),
      trade("CRYPTO:BTCUSD", 60, 2),
      trade("CRYPTO:BTCUSD", -20, 2),
      trade("CRYPTO:BTCUSD", 30, 2),
    ];
    const a = computeAnalytics(trades, []);
    expect(a.fills).toBe(7);
    expect(a.closed).toBe(5);
    // nets after each closing fill's own fees: 98, -42, 58, -22, 28
    expect(a.wins).toBe(3);
    expect(a.losses).toBe(2);
    expect(a.winRate).toBeCloseTo(60, 6);
    expect(a.avgWin).toBeCloseTo((98 + 58 + 28) / 3, 3);
    expect(a.avgLoss).toBeCloseTo((42 + 22) / 2, 3);
    expect(a.payoffRatio).toBeCloseTo((184 / 3) / 32, 6);
    expect(a.profitFactor).toBeCloseTo(184 / 64, 6);
    expect(a.expectancy).toBeCloseTo((98 - 42 + 58 - 22 + 28) / 5, 3);
    expect(a.best).toBe(98);
    expect(a.worst).toBe(-42);
    expect(a.totalFees).toBe(12);
    expect(a.netRealised).toBe(130 - 12); // realised 100-40+60-20+30 = 130, minus all fees
    expect(a.maxWinStreak).toBe(1);
    expect(a.maxLossStreak).toBe(1);
  });

  it("finds the longest win and loss streaks in time order, whatever the input order", () => {
    const seq = [5, 5, 5, -1, -1, 5, -1, -1, -1, -1, 5];
    const trades = seq.map((p) => trade("NASDAQ:AAPL", p));
    const a = computeAnalytics([...trades].reverse(), []);
    expect(a.maxWinStreak).toBe(3);
    expect(a.maxLossStreak).toBe(4);
  });

  it("has no profit factor or loss average until the first loss", () => {
    const a = computeAnalytics([trade("NASDAQ:AAPL", 50), trade("NASDAQ:AAPL", 20)], []);
    expect(a.profitFactor).toBeNull();
    expect(a.avgLoss).toBeNull();
    expect(a.payoffRatio).toBeNull();
    expect(a.winRate).toBe(100);
  });

  it("counts a fee-wiped closing trade as a loss", () => {
    const a = computeAnalytics([trade("NASDAQ:AAPL", 1, 3)], []);
    expect(a.losses).toBe(1);
    expect(a.wins).toBe(0);
    expect(a.worst).toBe(-2);
  });

  it("groups closed trades by asset class", () => {
    const a = computeAnalytics(
      [trade("NASDAQ:AAPL", 10), trade("NASDAQ:AAPL", -4), trade("CRYPTO:BTCUSD", 7), trade("NOPE:X", 99)],
      [],
    );
    expect(a.byClass).toEqual([
      { class: "equity_us", closed: 2, netPnl: 6 },
      { class: "crypto", closed: 1, netPnl: 7 },
    ]);
  });

  it("measures max drawdown from the equity curve", () => {
    const snaps: EquityPoint[] = [100, 120, 90, 110, 130, 104].map((equity, i) => ({ t: new Date(Date.UTC(2026, 11, 1, i)).toISOString(), equity }));
    const a = computeAnalytics([], snaps);
    // worst fall: 120 -> 90 is 25%; 130 -> 104 is 20%
    expect(a.maxDrawdownPct).toBeCloseTo(25, 6);
    expect(a.maxDrawdownAmount).toBe(30);
  });

  it("reports zero drawdown on a rising curve and none for a single point", () => {
    const rising = [1, 2, 3].map((equity, i) => ({ t: String(i), equity }));
    expect(computeAnalytics([], rising).maxDrawdownPct).toBe(0);
    expect(computeAnalytics([], [{ t: "0", equity: 5 }]).maxDrawdownPct).toBeNull();
  });

  it("keeps the curve short and keeps its first and last points", () => {
    const snaps = Array.from({ length: 1000 }, (_, i) => ({ t: String(i), equity: i }));
    const a = computeAnalytics([], snaps);
    expect(a.curve.length).toBe(240);
    expect(a.curve[0].equity).toBe(0);
    expect(a.curve[239].equity).toBe(999);
  });
});
