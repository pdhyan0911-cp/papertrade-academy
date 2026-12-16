import type { Db, Row } from "../db";
import { num } from "../db";
import { DEFAULT_WATCHLIST, getInstrument } from "../market/instruments";
import type { WalletCurrency } from "../market/types";
import { START_BALANCE } from "./rules";
import type { Account } from "./types";

const NAME_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _.-]{1,23}$/u;

export function validDisplayName(name: string): boolean {
  return NAME_PATTERN.test(name.trim());
}

function mapAccount(p: Row, w: Row): Account {
  return {
    id: String(p.id),
    email: String(p.email),
    displayName: String(p.display_name),
    currency: p.currency as WalletCurrency,
    locale: String(p.locale),
    startingBalance: num(w.starting_balance),
    cash: num(w.cash),
    resetCount: num(w.reset_count),
    createdAt: new Date(p.created_at as string).toISOString(),
  };
}

export async function getAccount(db: Db, userId: string): Promise<Account | null> {
  const p = await db.query(`select * from profiles where id = $1`, [userId]);
  if (p.length === 0) return null;
  const w = await db.query(`select * from wallets where user_id = $1`, [userId]);
  if (w.length === 0) return null;
  return mapAccount(p[0], w[0]);
}

export interface CreateAccountInput {
  id: string;
  email: string;
  displayName: string;
  currency: WalletCurrency;
  locale?: string;
}

/**
 * Creates the profile, the virtual wallet and a starter watchlist.
 * The caller must have already checked the 18+ and terms confirmations.
 */
export async function createAccount(db: Db, input: CreateAccountInput): Promise<Account> {
  const name = input.displayName.trim();
  if (!validDisplayName(name)) {
    throw new Error("Display name must be 2 to 24 characters: letters, numbers, spaces, dots, dashes or underscores.");
  }
  if (input.currency !== "USD" && input.currency !== "INR") throw new Error("Currency must be USD or INR.");
  const start = START_BALANCE[input.currency];

  await db.tx(async (q) => {
    const exists = await q.query(`select 1 from profiles where id = $1`, [input.id]);
    if (exists.length > 0) return;
    await q.query(
      `insert into profiles (id, email, display_name, currency, age_confirmed_at, terms_accepted_at, locale)
       values ($1, $2, $3, $4, now(), now(), $5)`,
      [input.id, input.email, name, input.currency, input.locale === "hi" ? "hi" : "en"],
    );
    await q.query(
      `insert into wallets (user_id, currency, starting_balance, cash, equity) values ($1, $2, $3, $3, $3)`,
      [input.id, input.currency, start],
    );
    await q.query(
      `insert into ledger (user_id, kind, amount, balance_after, ref) values ($1, 'initial', $2, $2, 'Starting virtual balance')`,
      [input.id, start],
    );
    let pos = 0;
    for (const symbol of DEFAULT_WATCHLIST) {
      await q.query(`insert into watchlist_items (user_id, list_no, symbol, position) values ($1, 1, $2, $3)`, [
        input.id,
        symbol,
        pos++,
      ]);
    }
  });

  const account = await getAccount(db, input.id);
  if (!account) throw new Error("Could not create the account.");
  return account;
}

/** Starts over: clears orders, positions, trades and the equity curve, restores the balance. */
export async function resetAccount(db: Db, userId: string): Promise<void> {
  await db.tx(async (q) => {
    const w = await q.query(`select starting_balance from wallets where user_id = $1 for update`, [userId]);
    if (w.length === 0) throw new Error("No account to reset.");
    const start = num(w[0].starting_balance);
    await q.query(`delete from orders where user_id = $1`, [userId]);
    await q.query(`delete from positions where user_id = $1`, [userId]);
    await q.query(`delete from trades where user_id = $1`, [userId]);
    await q.query(`delete from equity_snapshots where user_id = $1`, [userId]);
    await q.query(`delete from alerts where user_id = $1`, [userId]);
    await q.query(
      `update wallets set cash = $2, equity = $2, equity_at = now(), reset_count = reset_count + 1, updated_at = now() where user_id = $1`,
      [userId, start],
    );
    await q.query(
      `insert into ledger (user_id, kind, amount, balance_after, ref) values ($1, 'reset', 0, $2, 'Account reset')`,
      [userId, start],
    );
  });
}

/* ---------------------------------------------------------------- watchlist */

export const MAX_WATCHLIST_ITEMS = 50;

export async function getWatchlist(db: Db, userId: string, listNo = 1): Promise<string[]> {
  const rows = await db.query<{ symbol: string }>(
    `select symbol from watchlist_items where user_id = $1 and list_no = $2 order by position, symbol`,
    [userId, listNo],
  );
  return rows.map((r) => r.symbol).filter((s) => getInstrument(s));
}

export async function addToWatchlist(db: Db, userId: string, listNo: number, symbol: string): Promise<boolean> {
  if (!getInstrument(symbol)) return false;
  if (listNo < 1 || listNo > 5) return false;
  const count = await db.query<{ n: unknown }>(
    `select count(*) as n from watchlist_items where user_id = $1 and list_no = $2`,
    [userId, listNo],
  );
  if (num(count[0].n) >= MAX_WATCHLIST_ITEMS) return false;
  await db.query(
    `insert into watchlist_items (user_id, list_no, symbol, position)
     values ($1, $2, $3, coalesce((select max(position) + 1 from watchlist_items where user_id = $1 and list_no = $2), 0))
     on conflict do nothing`,
    [userId, listNo, symbol],
  );
  return true;
}

export async function removeFromWatchlist(db: Db, userId: string, listNo: number, symbol: string): Promise<void> {
  await db.query(`delete from watchlist_items where user_id = $1 and list_no = $2 and symbol = $3`, [
    userId,
    listNo,
    symbol,
  ]);
}
