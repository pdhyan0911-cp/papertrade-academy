import type { Db, Row } from "../db";
import { num } from "../db";
import type { WalletCurrency } from "../market/types";
import { getPortfolio, type Ctx } from "./engine";

/**
 * Leaderboard, follows and contests.
 *
 * Honest limits, repeated on the page: a trader's number is the equity saved the last time their
 * portfolio was calculated, so it is only as fresh as their last visit, and it is not tamper-proof.
 * There are no prizes and no free-text posts.
 */

export const MAX_FOLLOWS = 100;
export const BOARD_LIMIT = 50;
/** Contests are finalised a few at a time so one scheduler run stays fast. */
export const FINALISE_PER_RUN = 25;

/* ------------------------------------------------------------------ ranking */

export interface BoardInput {
  userId: string;
  name: string;
  currency: WalletCurrency;
  returnPct: number;
  trades: number;
  resets: number;
  asOf: string;
  following?: boolean;
}

export interface BoardRow extends BoardInput {
  rank: number;
  isYou: boolean;
}

/** Percentage return, rounded to two decimals so ties are real ties. */
export function returnPct(equity: number, base: number): number {
  if (!(base > 0) || !Number.isFinite(equity)) return 0;
  return Math.round(((equity - base) / base) * 10_000) / 100;
}

/** Best return first. Equal returns share a rank (1, 1, 3). Ties list the more active trader first. */
export function rankRows(rows: BoardInput[], viewerId: string | null): BoardRow[] {
  const sorted = [...rows].sort((a, b) => b.returnPct - a.returnPct || b.trades - a.trades || a.name.localeCompare(b.name) || a.userId.localeCompare(b.userId));
  const out: BoardRow[] = [];
  sorted.forEach((r, i) => {
    const rank = i > 0 && sorted[i - 1].returnPct === r.returnPct ? out[i - 1].rank : i + 1;
    out.push({ ...r, rank, isYou: r.userId === viewerId });
  });
  return out;
}

/** The first `limit` rows, plus the viewer's own row at the end if it falls outside them. */
export function topWithYou(rows: BoardRow[], limit: number): BoardRow[] {
  const top = rows.slice(0, limit);
  const you = rows.find((r) => r.isYou);
  return you && !top.includes(you) ? [...top, you] : top;
}

/* ----------------------------------------------------------------- contests */

export type ContestKind = "week" | "month";
export type ContestStatus = "open" | "ended";

export interface Contest {
  key: string;
  kind: ContestKind;
  startsAt: string;
  endsAt: string;
  status: ContestStatus;
}

const DAY = 86_400_000;
const ymd = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;
const ym = (d: Date) => `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}`;

/** Monday 00:00 UTC of the week that holds `d`. */
export function weekStart(d: Date): Date {
  const day = (d.getUTCDay() + 6) % 7; // Monday = 0
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - day));
}

function build(key: string, kind: ContestKind, start: Date, end: Date, now: Date): Contest {
  return { key, kind, startsAt: start.toISOString(), endsAt: end.toISOString(), status: now.getTime() < end.getTime() ? "open" : "ended" };
}

/** Weekly contests run Monday to Sunday and monthly ones run for a calendar month, all in UTC. */
export function parseContestKey(key: string, now: Date): Contest | null {
  const w = /^w-(\d{4})(\d{2})(\d{2})$/.exec(key);
  if (w) {
    const start = new Date(Date.UTC(Number(w[1]), Number(w[2]) - 1, Number(w[3])));
    if (ymd(start) !== `${w[1]}${w[2]}${w[3]}` || start.getUTCDay() !== 1) return null;
    return build(key, "week", start, new Date(start.getTime() + 7 * DAY), now);
  }
  const m = /^m-(\d{4})(\d{2})$/.exec(key);
  if (m) {
    const month = Number(m[2]);
    if (month < 1 || month > 12) return null;
    const start = new Date(Date.UTC(Number(m[1]), month - 1, 1));
    return build(key, "month", start, new Date(Date.UTC(Number(m[1]), month, 1)), now);
  }
  return null;
}

/** This week, this month, and the last finished week and month (for results). */
export function contestsAt(now: Date): Contest[] {
  const ws = weekStart(now);
  const lastWeek = new Date(ws.getTime() - 7 * DAY);
  const thisMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const lastMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1));
  const keys = [`w-${ymd(ws)}`, `m-${ym(thisMonth)}`, `w-${ymd(lastWeek)}`, `m-${ym(lastMonth)}`];
  return keys.map((k) => parseContestKey(k, now) as Contest);
}

export interface ContestInput {
  userId: string;
  name: string;
  currency: WalletCurrency;
  startEquity: number;
  equity: number;
  resetsNow: number;
  resetsAtJoin: number;
  disqualified: boolean;
  /** True once the end-of-contest equity has been saved. */
  final: boolean;
  asOf: string;
}

export interface ContestRow {
  userId: string;
  name: string;
  currency: WalletCurrency;
  returnPct: number;
  rank: number | null;
  isYou: boolean;
  disqualified: boolean;
  final: boolean;
  asOf: string;
}

/** Contest return is measured from the equity when the person joined. Resetting the account disqualifies the entry. */
export function rankContest(entries: ContestInput[], viewerId: string | null): ContestRow[] {
  const rows = entries.map((e) => {
    const dq = e.disqualified || (!e.final && e.resetsNow !== e.resetsAtJoin);
    return { e, dq, pct: returnPct(e.equity, e.startEquity) };
  });
  const live = rows.filter((r) => !r.dq).sort((a, b) => b.pct - a.pct || a.e.name.localeCompare(b.e.name) || a.e.userId.localeCompare(b.e.userId));
  const out: ContestRow[] = [];
  live.forEach((r, i) => {
    const rank = i > 0 && live[i - 1].pct === r.pct ? (out[i - 1].rank as number) : i + 1;
    out.push({ userId: r.e.userId, name: r.e.name, currency: r.e.currency, returnPct: r.pct, rank, isYou: r.e.userId === viewerId, disqualified: false, final: r.e.final, asOf: r.e.asOf });
  });
  for (const r of rows.filter((x) => x.dq)) {
    // Disqualified entries are shown only to their owner.
    if (r.e.userId === viewerId) {
      out.push({ userId: r.e.userId, name: r.e.name, currency: r.e.currency, returnPct: r.pct, rank: null, isYou: true, disqualified: true, final: r.e.final, asOf: r.e.asOf });
    }
  }
  return out;
}

/* ----------------------------------------------------------------------- db */

const iso = (v: unknown) => new Date(v as string).toISOString();

export async function setLeaderboardOptIn(db: Db, userId: string, optIn: boolean): Promise<void> {
  await db.query(`update profiles set leaderboard_opt_in = $2 where id = $1`, [userId, optIn]);
}

export async function isOptedIn(db: Db, userId: string): Promise<boolean> {
  const r = await db.query(`select leaderboard_opt_in from profiles where id = $1`, [userId]);
  return r[0]?.leaderboard_opt_in === true;
}

function mapBoard(r: Row): BoardInput {
  return {
    userId: String(r.id),
    name: String(r.display_name),
    currency: r.currency as WalletCurrency,
    returnPct: returnPct(num(r.equity), num(r.starting_balance)),
    trades: num(r.trades),
    resets: num(r.reset_count),
    asOf: iso(r.equity_at),
    following: r.following === true,
  };
}

/** Everyone who opted in and has made at least one trade, ranked. */
export async function loadBoard(db: Db, viewerId: string | null): Promise<BoardRow[]> {
  const rows = await db.query(
    `select p.id, p.display_name, w.currency, w.starting_balance, w.equity, w.equity_at, w.reset_count,
            (select count(*) from trades t where t.user_id = p.id) as trades,
            exists (select 1 from follows f where f.follower_id = $1 and f.followee_id = p.id) as following
       from profiles p join wallets w on w.user_id = p.id
      where p.leaderboard_opt_in = true
        and exists (select 1 from trades t where t.user_id = p.id)
      order by (w.equity - w.starting_balance) / w.starting_balance desc
      limit 2000`,
    [viewerId],
  );
  return rankRows(rows.map(mapBoard), viewerId);
}

export type FollowResult = { ok: true } | { ok: false; error: string };

export async function setFollow(db: Db, followerId: string, followeeId: string, follow: boolean): Promise<FollowResult> {
  if (followerId === followeeId) return { ok: false, error: "You cannot follow yourself." };
  if (!follow) {
    await db.query(`delete from follows where follower_id = $1 and followee_id = $2`, [followerId, followeeId]);
    return { ok: true };
  }
  const target = await db.query(`select leaderboard_opt_in from profiles where id = $1`, [followeeId]);
  if (target.length === 0 || target[0].leaderboard_opt_in !== true) return { ok: false, error: "That trader is not on the leaderboard." };
  const count = num((await db.query(`select count(*) as c from follows where follower_id = $1`, [followerId]))[0]?.c);
  const already = await db.query(`select 1 from follows where follower_id = $1 and followee_id = $2`, [followerId, followeeId]);
  if (already.length === 0 && count >= MAX_FOLLOWS) return { ok: false, error: `You can follow up to ${MAX_FOLLOWS} traders.` };
  await db.query(`insert into follows (follower_id, followee_id) values ($1, $2) on conflict do nothing`, [followerId, followeeId]);
  return { ok: true };
}

export interface TraderProfile {
  userId: string;
  name: string;
  currency: WalletCurrency;
  returnPct: number;
  rank: number | null;
  trades: number;
  closedTrades: number;
  winRatePct: number | null;
  resets: number;
  joinedAt: string;
  followers: number;
  following: boolean;
  isYou: boolean;
  onBoard: boolean;
  asOf: string;
}

/**
 * Public profile. Only people who opted in are visible to others. Holdings, orders and balances
 * are never shown, only the return and simple trade statistics.
 */
export async function traderProfile(db: Db, viewerId: string, targetId: string): Promise<TraderProfile | null> {
  const rows = await db.query(
    `select p.id, p.display_name, p.leaderboard_opt_in, p.created_at, w.currency, w.starting_balance, w.equity, w.equity_at, w.reset_count,
            (select count(*) from trades t where t.user_id = p.id) as trades,
            (select count(*) from trades t where t.user_id = p.id and t.realized_pnl <> 0) as closed,
            (select count(*) from trades t where t.user_id = p.id and t.realized_pnl > 0) as wins,
            (select count(*) from follows f where f.followee_id = p.id) as followers,
            exists (select 1 from follows f where f.follower_id = $1 and f.followee_id = p.id) as following
       from profiles p join wallets w on w.user_id = p.id
      where p.id = $2`,
    [viewerId, targetId],
  );
  const r = rows[0];
  if (!r) return null;
  const isYou = viewerId === targetId;
  const optedIn = r.leaderboard_opt_in === true;
  if (!optedIn && !isYou) return null;
  const board = await loadBoard(db, viewerId);
  const rank = board.find((b) => b.userId === targetId)?.rank ?? null;
  const closed = num(r.closed);
  return {
    userId: String(r.id),
    name: String(r.display_name),
    currency: r.currency as WalletCurrency,
    returnPct: returnPct(num(r.equity), num(r.starting_balance)),
    rank,
    trades: num(r.trades),
    closedTrades: closed,
    winRatePct: closed > 0 ? Math.round((num(r.wins) / closed) * 1000) / 10 : null,
    resets: num(r.reset_count),
    joinedAt: iso(r.created_at),
    followers: num(r.followers),
    following: r.following === true,
    isYou,
    onBoard: optedIn,
    asOf: iso(r.equity_at),
  };
}

/* ---------------------------------------------------------------- contests */

export type JoinResult = { ok: true } | { ok: false; error: string };

/** Joining records the equity right now as the starting line. Needs the leaderboard opt-in because standings are public. */
export async function joinContest(db: Db, userId: string, key: string, now: Date, equity: number, resets: number): Promise<JoinResult> {
  const contest = parseContestKey(key, now);
  if (!contest) return { ok: false, error: "Unknown contest." };
  if (contest.status !== "open") return { ok: false, error: "That contest has ended." };
  if (now.getTime() < new Date(contest.startsAt).getTime()) return { ok: false, error: "That contest has not started." };
  if (!(await isOptedIn(db, userId))) return { ok: false, error: "Turn on the leaderboard first. Contest standings are public." };
  const open = contestsAt(now).some((c) => c.key === key && c.status === "open");
  if (!open) return { ok: false, error: "That contest is not open for entries." };
  const inserted = await db.query(
    `insert into contest_entries (contest_key, user_id, start_equity, reset_count, joined_at) values ($1, $2, $3, $4, $5)
     on conflict do nothing returning user_id`,
    [key, userId, equity, resets, now],
  );
  return inserted.length > 0 ? { ok: true } : { ok: false, error: "You have already joined this contest." };
}

export async function loadContest(db: Db, key: string, viewerId: string | null): Promise<ContestRow[]> {
  const rows = await db.query(
    `select e.user_id, e.start_equity, e.reset_count as resets_at_join, e.final_equity, e.disqualified, e.finalized_at,
            p.display_name, p.leaderboard_opt_in, w.currency, w.equity, w.equity_at, w.reset_count
       from contest_entries e
       join profiles p on p.id = e.user_id
       join wallets w on w.user_id = e.user_id
      where e.contest_key = $1
      limit 2000`,
    [key],
  );
  const inputs: ContestInput[] = rows
    .filter((r) => r.leaderboard_opt_in === true || String(r.user_id) === viewerId)
    .map((r) => {
      const final = r.final_equity !== null && r.final_equity !== undefined;
      return {
        userId: String(r.user_id),
        name: String(r.display_name),
        currency: r.currency as WalletCurrency,
        startEquity: num(r.start_equity),
        equity: final ? num(r.final_equity) : num(r.equity),
        resetsNow: num(r.reset_count),
        resetsAtJoin: num(r.resets_at_join),
        disqualified: r.disqualified === true,
        final,
        asOf: final ? iso(r.finalized_at) : iso(r.equity_at),
      };
    });
  return rankContest(inputs, viewerId);
}

export async function myContestKeys(db: Db, userId: string): Promise<Set<string>> {
  const rows = await db.query(`select contest_key from contest_entries where user_id = $1`, [userId]);
  return new Set(rows.map((r) => String(r.contest_key)));
}

/**
 * Saves the end-of-contest equity for entries whose contest has ended. It recalculates each portfolio with
 * the latest delayed prices, so the saved number is from the first scheduler run after the end, not the exact end.
 */
export async function finaliseContests(ctx: Ctx, limit = FINALISE_PER_RUN): Promise<{ finalised: number; remaining: number }> {
  const now = ctx.market.now();
  const rows = await ctx.db.query(
    `select e.contest_key, e.user_id, e.reset_count, w.reset_count as resets_now
       from contest_entries e join wallets w on w.user_id = e.user_id
      where e.finalized_at is null`,
  );
  const due = rows.filter((r) => parseContestKey(String(r.contest_key), now)?.status === "ended");
  let finalised = 0;
  for (const r of due.slice(0, limit)) {
    const pf = await getPortfolio(ctx, String(r.user_id));
    if (!pf) continue;
    await ctx.db.query(
      `update contest_entries set final_equity = $3, disqualified = $4, finalized_at = $5 where contest_key = $1 and user_id = $2 and finalized_at is null`,
      [String(r.contest_key), String(r.user_id), pf.funds.equity, num(r.resets_now) !== num(r.reset_count), now],
    );
    finalised++;
  }
  return { finalised, remaining: Math.max(0, due.length - finalised) };
}
