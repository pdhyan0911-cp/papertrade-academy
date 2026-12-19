import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db";
import type { Quote } from "../market/types";
import { createAccount } from "./account";
import { MAX_ACTIVE_ALERTS, cancelAlert, checkAlerts, createAlert, isTriggered, listAlerts, listNotifications, markNotificationsRead } from "./alerts";
import type { Ctx, MarketPort } from "./engine";

let db: Db;
const NOW = new Date("2026-12-09T16:00:00Z");
let prices: Record<string, number> = {};
let failFor: string | null = null;

const market: MarketPort = {
  now: () => NOW,
  async getQuote(symbol) {
    if (symbol === failFor || prices[symbol] === undefined) throw new Error("no price");
    return { symbol, price: prices[symbol] } as Quote;
  },
  async getMinuteCandles() {
    return [];
  },
  async getCloseOn() {
    return null;
  },
  async getFxRates() {
    return { USD: 1, INR: 0.011, JPY: 0.0067, CAD: 0.71, CHF: 1.25, GBP: 1.3, AUD: 0.65, NZD: 0.6 };
  },
};
const ctx = (): Ctx => ({ db, market });

const A = "00000000-0000-4000-8000-0000000000a1";
const B = "00000000-0000-4000-8000-0000000000b2";

beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});
beforeEach(async () => {
  for (const t of ["notifications", "alerts", "watchlist_items", "wallets", "profiles"]) await db.query(`delete from ${t}`);
  prices = { "NASDAQ:AAPL": 200, "CRYPTO:BTCUSD": 90_000 };
  failFor = null;
  for (const [id, email] of [[A, "a@x.com"], [B, "b@x.com"]] as const) {
    await createAccount(db, { id, email, displayName: "Trader " + email[0], currency: "USD" });
  }
});

describe("isTriggered", () => {
  it("fires on equality and beyond, in the right direction only", () => {
    expect(isTriggered("above", 100, 100)).toBe(true);
    expect(isTriggered("above", 100, 101)).toBe(true);
    expect(isTriggered("above", 100, 99.99)).toBe(false);
    expect(isTriggered("below", 100, 100)).toBe(true);
    expect(isTriggered("below", 100, 99)).toBe(true);
    expect(isTriggered("below", 100, 100.01)).toBe(false);
  });
});

describe("createAlert", () => {
  it("rejects unknown instruments and bad prices", async () => {
    expect((await createAlert(db, A, { symbol: "NOPE:X", condition: "above", price: 10 })).ok).toBe(false);
    for (const price of [0, -5, NaN, Infinity, 1e13]) {
      expect((await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price })).ok, String(price)).toBe(false);
    }
  });

  it("caps active alerts per user, and cancelling frees a slot", async () => {
    for (let i = 0; i < MAX_ACTIVE_ALERTS; i++) {
      expect((await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 300 + i })).ok).toBe(true);
    }
    const over = await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 999 });
    expect(over.ok).toBe(false);
    // another user is not affected
    expect((await createAlert(db, B, { symbol: "NASDAQ:AAPL", condition: "above", price: 300 })).ok).toBe(true);
    const list = await listAlerts(db, A);
    expect(await cancelAlert(db, A, list[0].id)).toBe(true);
    expect((await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 999 })).ok).toBe(true);
  });

  it("cannot cancel someone else's alert", async () => {
    const r = await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 300 });
    if (!r.ok) throw new Error("setup");
    expect(await cancelAlert(db, B, r.alert.id)).toBe(false);
    expect((await listAlerts(db, A))[0].status).toBe("active");
  });
});

describe("checkAlerts", () => {
  it("fires an alert once, writes a notification, and leaves others alone", async () => {
    await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 210 });
    await createAlert(db, A, { symbol: "CRYPTO:BTCUSD", condition: "below", price: 80_000 });
    expect(await checkAlerts(ctx())).toEqual({ checked: 2, triggered: 0 });

    prices["NASDAQ:AAPL"] = 211.5;
    expect(await checkAlerts(ctx())).toEqual({ checked: 2, triggered: 1 });
    // a second pass finds only the still-active BTC alert and fires nothing
    expect(await checkAlerts(ctx())).toEqual({ checked: 1, triggered: 0 });

    const alerts = await listAlerts(db, A);
    expect(alerts.find((a) => a.symbol === "NASDAQ:AAPL")?.status).toBe("triggered");
    expect(alerts.find((a) => a.symbol === "NASDAQ:AAPL")?.triggeredAt).toBe(NOW.toISOString());
    expect(alerts.find((a) => a.symbol === "CRYPTO:BTCUSD")?.status).toBe("active");

    const n = await listNotifications(db, A);
    expect(n.items).toHaveLength(1);
    expect(n.unread).toBe(1);
    expect(n.items[0].title).toContain("AAPL");
    expect(n.items[0].title).toContain("210.00");
    expect(n.items[0].body).toContain("211.50");
  });

  it("two overlapping checks notify only once", async () => {
    await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "below", price: 250 });
    const [r1, r2] = await Promise.all([checkAlerts(ctx()), checkAlerts(ctx())]);
    expect(r1.triggered + r2.triggered).toBe(1);
    expect((await listNotifications(db, A)).items).toHaveLength(1);
  });

  it("a price failure on one symbol does not block the others", async () => {
    await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 100 });
    await createAlert(db, A, { symbol: "CRYPTO:BTCUSD", condition: "above", price: 50_000 });
    failFor = "NASDAQ:AAPL";
    const r = await checkAlerts(ctx());
    expect(r.triggered).toBe(1);
    const alerts = await listAlerts(db, A);
    expect(alerts.find((a) => a.symbol === "NASDAQ:AAPL")?.status).toBe("active"); // retried later
  });

  it("checking one user leaves other users' alerts untouched", async () => {
    await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 100 });
    await createAlert(db, B, { symbol: "NASDAQ:AAPL", condition: "above", price: 100 });
    expect(await checkAlerts(ctx(), A)).toEqual({ checked: 1, triggered: 1 });
    expect((await listAlerts(db, B))[0].status).toBe("active");
    expect((await listNotifications(db, B)).items).toHaveLength(0);
  });

  it("marks notifications read", async () => {
    await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 100 });
    await checkAlerts(ctx());
    expect((await listNotifications(db, A)).unread).toBe(1);
    await markNotificationsRead(db, A);
    const n = await listNotifications(db, A);
    expect(n.unread).toBe(0);
    expect(n.items[0].read).toBe(true);
  });

  it("deleting an account removes its alerts and notifications", async () => {
    await createAlert(db, A, { symbol: "NASDAQ:AAPL", condition: "above", price: 100 });
    await checkAlerts(ctx());
    await db.query(`delete from profiles where id = $1`, [A]);
    expect((await db.query(`select 1 from alerts where user_id = $1`, [A])).length).toBe(0);
    expect((await db.query(`select 1 from notifications where user_id = $1`, [A])).length).toBe(0);
  });
});
