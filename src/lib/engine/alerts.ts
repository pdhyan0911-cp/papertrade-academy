import type { Db } from "../db";
import { num } from "../db";
import { formatPrice } from "../format";
import { getInstrument } from "../market/instruments";
import type { Ctx } from "./engine";

export const MAX_ACTIVE_ALERTS = 20;

export type AlertCondition = "above" | "below";
export type AlertStatus = "active" | "triggered" | "cancelled";

export interface AlertRow {
  id: string;
  symbol: string;
  condition: AlertCondition;
  price: number;
  status: AlertStatus;
  createdAt: string;
  triggeredAt: string | null;
}

export interface NotificationRow {
  id: string;
  kind: string;
  title: string;
  body: string;
  read: boolean;
  createdAt: string;
}

export type AlertResult = { ok: true; alert: AlertRow } | { ok: false; error: string };

const iso = (v: unknown): string => new Date(v as string | number | Date).toISOString();

function mapAlert(r: Record<string, unknown>): AlertRow {
  return {
    id: String(r.id),
    symbol: String(r.symbol),
    condition: r.condition as AlertCondition,
    price: num(r.price),
    status: r.status as AlertStatus,
    createdAt: iso(r.created_at),
    triggeredAt: r.triggered_at ? iso(r.triggered_at) : null,
  };
}

/** An "above" alert fires when the price reaches the target or higher, "below" when it reaches it or lower. */
export function isTriggered(condition: AlertCondition, target: number, price: number): boolean {
  return condition === "above" ? price >= target : price <= target;
}

export async function createAlert(
  db: Db,
  userId: string,
  input: { symbol: string; condition: AlertCondition; price: number },
): Promise<AlertResult> {
  const inst = getInstrument(input.symbol);
  if (!inst) return { ok: false, error: "Unknown instrument." };
  if (!Number.isFinite(input.price) || input.price <= 0 || input.price >= 1e12) {
    return { ok: false, error: "Enter a price above zero." };
  }
  const active = await db.query<{ n: unknown }>(`select count(*) as n from alerts where user_id = $1 and status = 'active'`, [userId]);
  if (num(active[0].n) >= MAX_ACTIVE_ALERTS) {
    return { ok: false, error: `You can have ${MAX_ACTIVE_ALERTS} active alerts. Cancel one first.` };
  }
  const rows = await db.query(
    `insert into alerts (user_id, symbol, condition, price) values ($1, $2, $3, $4) returning *`,
    [userId, input.symbol, input.condition, input.price],
  );
  return { ok: true, alert: mapAlert(rows[0]) };
}

/** Active alerts first, then the most recent finished ones. */
export async function listAlerts(db: Db, userId: string): Promise<AlertRow[]> {
  const rows = await db.query(
    `select * from alerts where user_id = $1
     order by (status = 'active') desc, coalesce(triggered_at, created_at) desc
     limit 50`,
    [userId],
  );
  return rows.map(mapAlert);
}

export async function cancelAlert(db: Db, userId: string, alertId: string): Promise<boolean> {
  const rows = await db.query(`update alerts set status = 'cancelled' where id = $1 and user_id = $2 and status = 'active' returning id`, [
    alertId,
    userId,
  ]);
  return rows.length > 0;
}

/**
 * Looks at active alerts (one user's, or everyone's when `userId` is omitted) against the
 * latest delayed quotes. Each alert fires once: the status update only succeeds while the
 * alert is still active, so two overlapping checks cannot both notify.
 */
export async function checkAlerts(ctx: Ctx, userId?: string): Promise<{ checked: number; triggered: number }> {
  const rows = userId
    ? await ctx.db.query(`select * from alerts where status = 'active' and user_id = $1 limit 500`, [userId])
    : await ctx.db.query(`select * from alerts where status = 'active' order by created_at limit 2000`);
  if (rows.length === 0) return { checked: 0, triggered: 0 };

  const prices = new Map<string, number | null>();
  for (const symbol of new Set(rows.map((r) => String(r.symbol)))) {
    try {
      prices.set(symbol, (await ctx.market.getQuote(symbol)).price);
    } catch {
      prices.set(symbol, null); // no price right now: try again next time
    }
  }

  let triggered = 0;
  const now = ctx.market.now();
  for (const r of rows) {
    const price = prices.get(String(r.symbol));
    const target = num(r.price);
    const condition = r.condition as AlertCondition;
    if (price === null || price === undefined || !isTriggered(condition, target, price)) continue;
    const inst = getInstrument(String(r.symbol));
    const fired = await ctx.db.tx(async (q) => {
      const done = await q.query(`update alerts set status = 'triggered', triggered_at = $2 where id = $1 and status = 'active' returning id`, [r.id, now]);
      if (done.length === 0) return false;
      const dec = inst?.decimals ?? 2;
      const word = condition === "above" ? "reached or passed" : "fell to or below";
      await q.query(`insert into notifications (user_id, kind, title, body, created_at) values ($1, 'alert', $2, $3, $4)`, [
        r.user_id,
        `${inst?.ticker ?? r.symbol} ${word} ${formatPrice(target, dec)}`,
        `Latest delayed price: ${formatPrice(price, dec)}.`,
        now,
      ]);
      return true;
    });
    if (fired) triggered++;
  }
  return { checked: rows.length, triggered };
}

export async function listNotifications(db: Db, userId: string): Promise<{ items: NotificationRow[]; unread: number }> {
  const rows = await db.query(`select * from notifications where user_id = $1 order by created_at desc limit 30`, [userId]);
  const unread = await db.query<{ n: unknown }>(`select count(*) as n from notifications where user_id = $1 and read = false`, [userId]);
  return {
    items: rows.map((r) => ({
      id: String(r.id),
      kind: String(r.kind),
      title: String(r.title),
      body: String(r.body),
      read: Boolean(r.read),
      createdAt: iso(r.created_at),
    })),
    unread: num(unread[0].n),
  };
}

export async function markNotificationsRead(db: Db, userId: string): Promise<void> {
  await db.query(`update notifications set read = true where user_id = $1 and read = false`, [userId]);
}
