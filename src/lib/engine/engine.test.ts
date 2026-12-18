import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db";
import { getInstrument } from "../market/instruments";
import { delayMinutes } from "../market/hours";
import type { Candle, Quote } from "../market/types";
import { createAccount, getAccount, resetAccount, addToWatchlist, getWatchlist, removeFromWatchlist } from "./account";
import {
  cancelOrder,
  getPortfolio,
  listLedger,
  listOrders,
  listTrades,
  placeOrder,
  processOpenOrders,
  squareOffMarginPositions,
  type Ctx,
  type MarketPort,
} from "./engine";

// Wednesday 2026-12-09 16:00 UTC = 11:00 ET (US open) = 21:30 IST (NSE closed)
const US_OPEN = new Date("2026-12-09T16:00:00Z");

function world(start: Date) {
  let now = start;
  const prices: Record<string, number> = {
    "NASDAQ:AAPL": 200,
    "NSE:RELIANCE": 1500,
    "CRYPTO:BTCUSD": 90_000,
    "FX:EURUSD": 1.1,
    "FX:USDINR": 90,
    "FX:USDJPY": 150,
    "FX:USDCAD": 1.4,
    "FX:USDCHF": 0.8,
    "FX:GBPUSD": 1.3,
    "FX:AUDUSD": 0.65,
    "FX:NZDUSD": 0.6,
    "FX:EURGBP": 0.85,
    "FX:EURJPY": 165,
  };
  const candles: Record<string, Candle[]> = {};
  const market: MarketPort = {
    now: () => now,
    async getQuote(symbol) {
      const inst = getInstrument(symbol)!;
      const price = prices[symbol];
      if (!price) throw new Error("no price for " + symbol);
      const q: Quote = {
        symbol,
        price,
        prevClose: price,
        change: 0,
        changePct: 0,
        dayHigh: price,
        dayLow: price,
        dayOpen: price,
        volume: 0,
        asOf: Math.floor(now.getTime() / 1000) - delayMinutes(inst) * 60,
        delayMin: delayMinutes(inst),
        source: "demo",
        currency: inst.quoteCurrency,
        marketOpen: true,
      };
      return q;
    },
    async getMinuteCandles(symbol) {
      return candles[symbol] ?? [];
    },
    async getFxRates() {
      return { USD: 1, INR: 1 / prices["FX:USDINR"], JPY: 1 / prices["FX:USDJPY"], CAD: 1 / prices["FX:USDCAD"], CHF: 1 / prices["FX:USDCHF"], GBP: prices["FX:GBPUSD"], AUD: prices["FX:AUDUSD"], NZD: prices["FX:NZDUSD"] };
    },
  };
  return {
    market,
    setPrice: (s: string, p: number) => (prices[s] = p),
    setNow: (d: Date) => (now = d),
    /** Minute candles starting right after the placement time, given as [open, high, low, close]. */
    setCandles(symbol: string, from: Date, ohlc: Array<[number, number, number, number]>) {
      const inst = getInstrument(symbol)!;
      const base = Math.floor((from.getTime() / 1000 - delayMinutes(inst) * 60) / 60) * 60;
      candles[symbol] = ohlc.map(([o, h, l, c], i) => ({ time: base + i * 60, open: o, high: h, low: l, close: c, volume: 1 }));
    },
  };
}

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

let n = 0;
async function newUser(currency: "USD" | "INR" = "USD") {
  n++;
  const id = `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
  await createAccount(db, { id, email: `u${n}@test.dev`, displayName: `Trader ${n}`, currency });
  return id;
}

describe("account", () => {
  it("creates a wallet with the right starting balance and a starter watchlist", async () => {
    const usd = await newUser("USD");
    const inr = await newUser("INR");
    expect((await getAccount(db, usd))!.cash).toBe(100_000);
    expect((await getAccount(db, inr))!.cash).toBe(1_000_000);
    expect((await getWatchlist(db, usd)).length).toBeGreaterThan(5);
    const ledger = await listLedger(db, usd);
    expect(ledger[0].kind).toBe("initial");
  });
  it("rejects bad display names and is idempotent", async () => {
    await expect(
      createAccount(db, { id: "00000000-0000-4000-8000-999999999999", email: "x@y.z", displayName: "<script>", currency: "USD" }),
    ).rejects.toThrow();
    const id = await newUser();
    await createAccount(db, { id, email: "again@test.dev", displayName: "Other name", currency: "INR" });
    expect((await getAccount(db, id))!.currency).toBe("USD"); // unchanged
  });
  it("watchlist add, dedupe, remove", async () => {
    const id = await newUser();
    expect(await addToWatchlist(db, id, 1, "NSE:ITC")).toBe(true);
    await addToWatchlist(db, id, 1, "NSE:ITC");
    expect((await getWatchlist(db, id)).filter((s) => s === "NSE:ITC")).toHaveLength(1);
    expect(await addToWatchlist(db, id, 1, "FAKE:SYMBOL")).toBe(false);
    await removeFromWatchlist(db, id, 1, "NSE:ITC");
    expect(await getWatchlist(db, id)).not.toContain("NSE:ITC");
  });
});

describe("market orders", () => {
  let ctx: Ctx;
  let w: ReturnType<typeof world>;
  beforeEach(() => {
    w = world(US_OPEN);
    ctx = { db, market: w.market };
  });

  it("delivery buy then sell: cash, holding, trades and ledger all agree", async () => {
    const u = await newUser();
    const buy = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 10 });
    expect(buy.ok).toBe(true);
    if (!buy.ok) return;
    expect(buy.order.status).toBe("complete");
    expect(buy.order.avgFillPrice!).toBeGreaterThan(200); // slippage on a buy
    const cost = 10 * buy.order.avgFillPrice!;
    let p = (await getPortfolio(ctx, u))!;
    expect(p.holdings).toHaveLength(1);
    expect(p.funds.cash).toBeCloseTo(100_000 - cost, 2);
    expect(p.funds.equity).toBeLessThan(100_000); // paid the spread

    w.setPrice("NASDAQ:AAPL", 220);
    const sell = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "sell", type: "market", product: "delivery", quantity: 10 });
    expect(sell.ok).toBe(true);
    p = (await getPortfolio(ctx, u))!;
    expect(p.holdings).toHaveLength(0);
    // 10 shares x $20 move = $200 gross, minus the spread on both fills and the US sell-side fees
    expect(p.funds.cash).toBeGreaterThan(100_190);
    expect(p.funds.cash).toBeLessThan(100_200);
    expect(p.funds.equity).toBeCloseTo(p.funds.cash, 4);

    const trades = await listTrades(db, u);
    expect(trades).toHaveLength(2);
    const ledger = await listLedger(db, u);
    // Ledger balance_after always matches the real cash.
    expect(ledger[0].balanceAfter).toBeCloseTo(p.funds.cash, 2);
  });

  it("cannot sell what you do not hold, and delivery cannot short", async () => {
    const u = await newUser();
    const r = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "sell", type: "market", product: "delivery", quantity: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("no_holdings");
    const orders = await listOrders(db, u);
    expect(orders[0].status).toBe("rejected"); // rejections stay in the order book
  });

  it("rejects when funds are insufficient and records the rejection", async () => {
    const u = await newUser();
    const r = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 600 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("insufficient_funds");
    expect((await getAccount(db, u))!.cash).toBe(100_000);
  });

  it("margin lets you buy more than your cash, and short selling works", async () => {
    const u = await newUser();
    // $200 x 1000 = $200,000 notional, 4x leverage needs $50,000 margin
    const long = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "margin", quantity: 1000 });
    expect(long.ok).toBe(true);
    let p = (await getPortfolio(ctx, u))!;
    expect(p.positions).toHaveLength(1);
    expect(p.funds.marginUsed).toBeGreaterThan(49_000);
    expect(p.funds.cash).toBe(100_000); // US buys carry no fees; notional is blocked as margin, not paid

    // cannot blow past the margin limit
    const tooBig = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "margin", quantity: 1000 });
    expect(tooBig.ok).toBe(false);

    // close the long, then short and cover at a lower price
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "sell", type: "market", product: "margin", quantity: 1000 });
    p = (await getPortfolio(ctx, u))!;
    expect(p.positions).toHaveLength(0);
    expect(p.funds.marginUsed).toBe(0);

    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "sell", type: "market", product: "margin", quantity: 100 });
    w.setPrice("NASDAQ:AAPL", 180);
    const before = (await getPortfolio(ctx, u))!;
    expect(before.positions[0].quantity).toBe(-100);
    expect(before.positions[0].pnl).toBeGreaterThan(1_900); // ~ $2,000 unrealized on the short
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "margin", quantity: 100 });
    const after = (await getPortfolio(ctx, u))!;
    expect(after.positions).toHaveLength(0);
    expect(after.funds.cash).toBeGreaterThan(100_000 - 1_000); // net positive from the short, minus earlier costs
  });

  it("market orders are rejected while the exchange is closed (NSE at night)", async () => {
    const u = await newUser("INR");
    const r = await placeOrder(ctx, u, { symbol: "NSE:RELIANCE", side: "buy", type: "market", product: "delivery", quantity: 1 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.code).toBe("market_closed");
  });

  it("rejects bad input without touching the book", async () => {
    const u = await newUser();
    const cases = [
      { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 1.5 },
      { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 1 },
      { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 1, limitPrice: 1000 },
      { symbol: "INDEX:SPX", side: "buy", type: "market", product: "delivery", quantity: 1 },
      { symbol: "FX:EURUSD", side: "buy", type: "market", product: "delivery", quantity: 1000 },
      { symbol: "NASDAQ:AAPL", side: "sell", type: "stop", product: "margin", quantity: 1, triggerPrice: 250 },
    ] as const;
    for (const c of cases) {
      const r = await placeOrder(ctx, u, { ...c });
      expect(r.ok).toBe(false);
    }
    expect((await listOrders(db, u)).length).toBe(0);
  });

  it("a cross pair quoted in pounds is valued in the wallet currency through the pound", async () => {
    const usd = await newUser("USD");
    const inr = await newUser("INR");
    const order = { symbol: "FX:EURGBP", side: "buy", type: "market", product: "margin", quantity: 100_000 } as const;
    expect((await placeOrder(ctx, usd, order)).ok).toBe(true);
    expect((await placeOrder(ctx, inr, order)).ok).toBe(true);
    // 100,000 x 0.85 = 85,000 pounds = $110,500 at 1.30; 20x leverage blocks about $5,525
    let pu = (await getPortfolio(ctx, usd))!;
    expect(pu.funds.marginUsed).toBeGreaterThan(5_500);
    expect(pu.funds.marginUsed).toBeLessThan(5_560);
    w.setPrice("FX:EURGBP", 0.86);
    pu = (await getPortfolio(ctx, usd))!;
    const pi = (await getPortfolio(ctx, inr))!;
    // about 0.0099 pounds x 100,000 = 990 pounds, after the cross spread
    expect(pu.positions[0].pnl).toBeGreaterThan(1_250);
    expect(pu.positions[0].pnl).toBeLessThan(1_300);
    // the same position in rupees: pounds x 1.30 x 90 rupees per dollar
    expect(pi.positions[0].pnl / pu.positions[0].pnl).toBeCloseTo(90, 0);
  });

  it("an INR wallet trading a US stock converts at the live rate", async () => {
    const u = await newUser("INR");
    const r = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 10 });
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const costInr = 10 * r.order.avgFillPrice! * 90;
    const p = (await getPortfolio(ctx, u))!;
    expect(p.funds.cash).toBeCloseTo(1_000_000 - costInr, 0);
    // rupee weakens: the same holding is worth more rupees
    w.setPrice("FX:USDINR", 95);
    const p2 = (await getPortfolio(ctx, u))!;
    expect(p2.holdings[0].pnl).toBeGreaterThan(9_000); // 10 x $200 x 5 rupees = 10,000 minus spread
  });
});

describe("pending orders", () => {
  let ctx: Ctx;
  let w: ReturnType<typeof world>;
  beforeEach(() => {
    w = world(US_OPEN);
    ctx = { db, market: w.market };
  });

  it("a limit buy waits, reserves cash, then fills when price touches it", async () => {
    const u = await newUser();
    const r = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 10, limitPrice: 190 });
    expect(r.ok && r.order.status).toBe("open");
    let p = (await getPortfolio(ctx, u))!;
    expect(p.funds.reserved).toBeGreaterThan(1_899);
    expect(p.funds.available).toBeLessThan(p.funds.cash);

    // price never reaches 190
    w.setNow(new Date(US_OPEN.getTime() + 5 * 60_000));
    w.setCandles("NASDAQ:AAPL", US_OPEN, [[200, 201, 195, 199], [199, 200, 192, 193]]);
    let s = await processOpenOrders(ctx, { userId: u });
    expect(s.filled).toBe(0);

    // touches 189
    w.setCandles("NASDAQ:AAPL", US_OPEN, [[200, 201, 195, 199], [199, 200, 189, 191]]);
    s = await processOpenOrders(ctx, { userId: u });
    expect(s.filled).toBe(1);
    p = (await getPortfolio(ctx, u))!;
    expect(p.holdings[0].avgPrice).toBe(190);
    expect(p.funds.reserved).toBe(0);
    expect(p.funds.cash).toBeCloseTo(100_000 - 1_900, 2);
  });

  it("cancel releases the reservation", async () => {
    const u = await newUser();
    const r = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 10, limitPrice: 190 });
    if (!r.ok) throw new Error("setup");
    expect((await getPortfolio(ctx, u))!.funds.reserved).toBeGreaterThan(0);
    const c = await cancelOrder(ctx, u, r.order.id);
    expect(c.ok).toBe(true);
    expect((await getPortfolio(ctx, u))!.funds.reserved).toBe(0);
    expect((await cancelOrder(ctx, u, r.order.id)).ok).toBe(false); // already cancelled
  });

  it("a user cannot cancel someone else's order", async () => {
    const a = await newUser();
    const b = await newUser();
    const r = await placeOrder(ctx, a, { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 1, limitPrice: 190 });
    if (!r.ok) throw new Error("setup");
    expect((await cancelOrder(ctx, b, r.order.id)).ok).toBe(false);
  });

  it("reserved cash stops a second order from over-committing funds", async () => {
    const u = await newUser();
    const a = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 300, limitPrice: 190 });
    expect(a.ok).toBe(true); // reserves $57,000
    const b = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "limit", product: "delivery", quantity: 300, limitPrice: 190 });
    expect(b.ok).toBe(false);
    if (!b.ok) expect(b.code).toBe("insufficient_funds");
  });

  it("stop-loss sells a long when price falls through the trigger", async () => {
    const u = await newUser();
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 10 });
    const sl = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "sell", type: "stop", product: "delivery", quantity: 10, triggerPrice: 190 });
    expect(sl.ok).toBe(true);
    w.setNow(new Date(US_OPEN.getTime() + 5 * 60_000));
    w.setCandles("NASDAQ:AAPL", US_OPEN, [[200, 200, 195, 196], [196, 196, 185, 186]]);
    w.setPrice("NASDAQ:AAPL", 186);
    const s = await processOpenOrders(ctx, { userId: u });
    expect(s.filled).toBe(1);
    const p = (await getPortfolio(ctx, u))!;
    expect(p.holdings).toHaveLength(0);
    const sells = (await listTrades(db, u)).filter((t) => t.side === "sell");
    expect(sells[0].price).toBeLessThanOrEqual(190); // filled at the stop, slightly worse from slippage
    expect(sells[0].price).toBeGreaterThan(189);
  });

  it("limit orders queue while the market is closed and do not fill until it opens", async () => {
    const wn = world(new Date("2026-12-09T20:00:00Z")); // NSE closed
    const c2: Ctx = { db, market: wn.market };
    const u = await newUser("INR");
    const r = await placeOrder(c2, u, { symbol: "NSE:RELIANCE", side: "buy", type: "limit", product: "delivery", quantity: 10, limitPrice: 1450 });
    expect(r.ok && r.order.status).toBe("open");
    wn.setCandles("NSE:RELIANCE", new Date("2026-12-09T20:00:00Z"), [[1440, 1450, 1430, 1445]]);
    const s = await processOpenOrders(c2, { userId: u });
    expect(s.filled).toBe(0); // closed market: nothing executes
  });
});

describe("bracket orders", () => {
  it("entry fills, target hits, the stop-loss leg is cancelled and profit is booked", async () => {
    const w = world(US_OPEN);
    const ctx: Ctx = { db, market: w.market };
    const u = await newUser();
    const r = await placeOrder(ctx, u, {
      symbol: "NASDAQ:AAPL",
      side: "buy",
      type: "market",
      product: "margin",
      quantity: 100,
      bracket: { target: 210, stoploss: 195 },
    });
    expect(r.ok).toBe(true);
    let open = await listOrders(db, u, { open: true });
    expect(open.map((o) => o.bracketRole).sort()).toEqual(["stoploss", "target"]);

    w.setNow(new Date(US_OPEN.getTime() + 10 * 60_000));
    w.setCandles("NASDAQ:AAPL", US_OPEN, [[200, 205, 199, 204], [204, 211, 203, 210]]);
    w.setPrice("NASDAQ:AAPL", 210);
    const s = await processOpenOrders(ctx, { userId: u });
    expect(s.filled).toBe(1);
    open = await listOrders(db, u, { open: true });
    expect(open).toHaveLength(0);
    const all = await listOrders(db, u);
    expect(all.find((o) => o.bracketRole === "stoploss")!.status).toBe("cancelled");
    expect(all.find((o) => o.bracketRole === "target")!.status).toBe("complete");
    const p = (await getPortfolio(ctx, u))!;
    expect(p.positions).toHaveLength(0);
    expect(p.funds.cash).toBeGreaterThan(100_000 + 900); // ~ +$1,000 minus costs
  });

  it("validates target and stop-loss sides", async () => {
    const w = world(US_OPEN);
    const ctx: Ctx = { db, market: w.market };
    const u = await newUser();
    const bad = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "margin", quantity: 10, bracket: { target: 190, stoploss: 210 } });
    expect(bad.ok).toBe(false);
    const delivery = await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 10, bracket: { target: 210, stoploss: 190 } });
    expect(delivery.ok).toBe(false);
  });

  it("exit legs cancel themselves if the position was closed manually", async () => {
    const w = world(US_OPEN);
    const ctx: Ctx = { db, market: w.market };
    const u = await newUser();
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "margin", quantity: 50, bracket: { target: 230, stoploss: 180 } });
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "sell", type: "market", product: "margin", quantity: 50 });
    w.setNow(new Date(US_OPEN.getTime() + 60_000));
    const s = await processOpenOrders(ctx, { userId: u });
    expect(s.cancelled).toBe(2);
    expect(await listOrders(db, u, { open: true })).toHaveLength(0);
  });
});

describe("square-off and reset", () => {
  it("squares off leveraged equity positions before the close", async () => {
    // 20:55 UTC = 15:55 ET, five minutes before the US close
    const w = world(new Date("2026-12-09T20:55:00Z"));
    const ctx: Ctx = { db, market: w.market };
    const u = await newUser();
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "margin", quantity: 10 });
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 5 });
    const r = await squareOffMarginPositions(ctx);
    expect(r.closed).toBeGreaterThanOrEqual(1);
    const p = (await getPortfolio(ctx, u))!;
    expect(p.positions).toHaveLength(0);
    expect(p.holdings).toHaveLength(1); // delivery is untouched
  });

  it("crypto margin positions are never squared off", async () => {
    const w = world(new Date("2026-12-09T20:55:00Z"));
    const ctx: Ctx = { db, market: w.market };
    const u = await newUser();
    const r = await placeOrder(ctx, u, { symbol: "CRYPTO:BTCUSD", side: "buy", type: "market", product: "margin", quantity: 0.1 });
    expect(r.ok).toBe(true);
    await squareOffMarginPositions(ctx);
    expect((await getPortfolio(ctx, u))!.positions).toHaveLength(1);
  });

  it("reset restores the balance and clears trading history", async () => {
    const w = world(US_OPEN);
    const ctx: Ctx = { db, market: w.market };
    const u = await newUser();
    await placeOrder(ctx, u, { symbol: "NASDAQ:AAPL", side: "buy", type: "market", product: "delivery", quantity: 10 });
    await resetAccount(db, u);
    const p = (await getPortfolio(ctx, u))!;
    expect(p.holdings).toHaveLength(0);
    expect(p.funds.cash).toBe(100_000);
    expect((await listTrades(db, u)).length).toBe(0);
    expect((await getAccount(db, u))!.resetCount).toBe(1);
  });
});
