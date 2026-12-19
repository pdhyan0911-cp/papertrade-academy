import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db";
import { createAccount, resetAccount } from "./account";
import type { Ctx, MarketPort } from "./engine";
import {
  BOARD_LIMIT,
  MAX_FOLLOWS,
  contestsAt,
  finaliseContests,
  isOptedIn,
  joinContest,
  loadBoard,
  loadContest,
  parseContestKey,
  rankContest,
  rankRows,
  returnPct,
  setFollow,
  setLeaderboardOptIn,
  topWithYou,
  traderProfile,
  weekStart,
  type BoardInput,
  type ContestInput,
} from "./social";

const row = (userId: string, pct: number, trades = 1, name = userId): BoardInput => ({
  userId,
  name,
  currency: "USD",
  returnPct: pct,
  trades,
  resets: 0,
  asOf: "2026-12-19T00:00:00.000Z",
});

describe("ranking", () => {
  it("computes return as a percentage of the starting balance, to two decimals", () => {
    expect(returnPct(110_000, 100_000)).toBe(10);
    expect(returnPct(99_000.5, 100_000)).toBe(-1);
    expect(returnPct(100_123.456, 100_000)).toBe(0.12);
    expect(returnPct(5, 0)).toBe(0);
  });
  it("orders by return and shares a rank on equal returns", () => {
    const out = rankRows([row("a", 5), row("b", 12), row("c", 5), row("d", -3)], "d");
    expect(out.map((r) => [r.userId, r.rank])).toEqual([
      ["b", 1],
      ["a", 2],
      ["c", 2],
      ["d", 4],
    ]);
    expect(out.find((r) => r.userId === "d")!.isYou).toBe(true);
  });
  it("breaks ties by activity, then name", () => {
    const out = rankRows([row("a", 5, 2, "Zed"), row("b", 5, 9, "Amy"), row("c", 5, 2, "Bob")], null);
    expect(out.map((r) => r.userId)).toEqual(["b", "c", "a"]);
  });
  it("keeps the viewer visible when they are outside the top list", () => {
    const rows = rankRows(Array.from({ length: 80 }, (_, i) => row(`u${i}`, 80 - i)), "u70");
    const shown = topWithYou(rows, BOARD_LIMIT);
    expect(shown).toHaveLength(BOARD_LIMIT + 1);
    expect(shown[shown.length - 1].userId).toBe("u70");
    expect(shown[shown.length - 1].rank).toBe(71);
    expect(topWithYou(rankRows([row("a", 1)], "a"), BOARD_LIMIT)).toHaveLength(1);
  });
});

describe("contest calendar", () => {
  const wed = new Date("2026-12-09T10:00:00Z");
  it("finds Monday 00:00 UTC of the week", () => {
    expect(weekStart(wed).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(weekStart(new Date("2026-12-13T23:59:59Z")).toISOString()).toBe("2026-12-07T00:00:00.000Z");
    expect(weekStart(new Date("2026-12-14T00:00:00Z")).toISOString()).toBe("2026-12-14T00:00:00.000Z");
  });
  it("lists this week and month as open and the previous ones as ended", () => {
    const list = contestsAt(wed);
    expect(list.map((c) => c.key)).toEqual(["w-20261207", "m-202612", "w-20261130", "m-202611"]);
    expect(list.map((c) => c.status)).toEqual(["open", "open", "ended", "ended"]);
    expect(list[0].endsAt).toBe("2026-12-14T00:00:00.000Z");
    expect(list[1].endsAt).toBe("2027-01-01T00:00:00.000Z");
  });
  it("handles the year boundary", () => {
    const list = contestsAt(new Date("2027-01-02T00:00:00Z"));
    expect(list.map((c) => c.key)).toEqual(["w-20261228", "m-202701", "w-20261221", "m-202612"]);
  });
  it("accepts only well-formed keys on a real Monday or month", () => {
    expect(parseContestKey("w-20261207", wed)).not.toBeNull();
    expect(parseContestKey("w-20261208", wed)).toBeNull(); // Tuesday
    expect(parseContestKey("w-20261331", wed)).toBeNull();
    expect(parseContestKey("m-202613", wed)).toBeNull();
    expect(parseContestKey("m-202600", wed)).toBeNull();
    expect(parseContestKey("x-1", wed)).toBeNull();
    expect(parseContestKey("w-20261207; drop table profiles", wed)).toBeNull();
  });
});

describe("contest ranking", () => {
  const e = (userId: string, start: number, equity: number, extra: Partial<ContestInput> = {}): ContestInput => ({
    userId,
    name: userId,
    currency: "USD",
    startEquity: start,
    equity,
    resetsNow: 0,
    resetsAtJoin: 0,
    disqualified: false,
    final: false,
    asOf: "2026-12-19T00:00:00.000Z",
    ...extra,
  });
  it("measures return from each person's own starting equity", () => {
    const out = rankContest([e("a", 100_000, 101_000), e("b", 90_000, 99_000)], null);
    expect(out.map((r) => [r.userId, r.returnPct, r.rank])).toEqual([
      ["b", 10, 1],
      ["a", 1, 2],
    ]);
  });
  it("disqualifies a reset during the contest and shows it only to its owner", () => {
    const entries = [e("a", 100_000, 120_000), e("b", 100_000, 100_000, { resetsNow: 1 })];
    expect(rankContest(entries, "a").map((r) => r.userId)).toEqual(["a"]);
    const own = rankContest(entries, "b");
    expect(own.map((r) => r.userId)).toEqual(["a", "b"]);
    expect(own[1]).toMatchObject({ disqualified: true, rank: null, isYou: true });
  });
  it("trusts the stored flag once a contest is final", () => {
    // The wallet was reset after the end, which must not undo a finished result.
    const out = rankContest([e("a", 100_000, 105_000, { final: true, resetsNow: 3 })], null);
    expect(out[0]).toMatchObject({ rank: 1, returnPct: 5, final: true });
    const dq = rankContest([e("a", 100_000, 105_000, { final: true, disqualified: true })], null);
    expect(dq).toHaveLength(0);
  });
});

let db: Db;
beforeAll(async () => {
  db = await createTestDb();
});
afterAll(async () => {
  await db.close();
});

let n = 0;
async function user(name: string, currency: "USD" | "INR" = "USD", trades = 1) {
  n++;
  const id = `00000000-0000-4000-9000-${String(n).padStart(12, "0")}`;
  await createAccount(db, { id, email: `s${n}@test.dev`, displayName: name, currency });
  for (let i = 0; i < trades; i++) {
    await db.query(
      `insert into trades (user_id, symbol, side, product, quantity, price, realized_pnl) values ($1, 'NASDAQ:AAPL', 'sell', 'delivery', 1, 100, $2)`,
      [id, i % 2 === 0 ? 10 : -5],
    );
  }
  return id;
}
const setEquity = (id: string, equity: number) => db.query(`update wallets set equity = $2, equity_at = now() where user_id = $1`, [id, equity]);

describe("leaderboard (database)", () => {
  it("shows only people who opted in and have traded", async () => {
    const a = await user("Ann");
    const b = await user("Bob");
    const c = await user("Cat", "USD", 0);
    await setEquity(a, 110_000);
    await setEquity(b, 120_000);
    await setEquity(c, 150_000);
    expect(await isOptedIn(db, a)).toBe(false);
    await setLeaderboardOptIn(db, a, true);
    await setLeaderboardOptIn(db, c, true); // opted in but has not traded
    const board = await loadBoard(db, a);
    const names = board.map((r) => r.name);
    expect(names).toContain("Ann");
    expect(names).not.toContain("Bob"); // did not opt in
    expect(names).not.toContain("Cat"); // no trades
    await setLeaderboardOptIn(db, b, true);
    expect((await loadBoard(db, a))[0]).toMatchObject({ name: "Bob", returnPct: 20, rank: 1 });
    await setLeaderboardOptIn(db, a, false);
    expect((await loadBoard(db, a)).map((r) => r.name)).not.toContain("Ann");
  });
  it("compares US and Indian wallets by percentage, not by amount", async () => {
    const us = await user("UsTrader", "USD");
    const inn = await user("InTrader", "INR");
    await setEquity(us, 101_000); // +1%
    await setEquity(inn, 1_050_000); // +5%
    await setLeaderboardOptIn(db, us, true);
    await setLeaderboardOptIn(db, inn, true);
    const board = await loadBoard(db, us);
    expect(board.findIndex((r) => r.name === "InTrader")).toBeLessThan(board.findIndex((r) => r.name === "UsTrader"));
    expect(board.find((r) => r.name === "InTrader")!.returnPct).toBe(5);
  });
  it("reports resets so a fresh start is visible", async () => {
    const id = await user("Resetter");
    await setLeaderboardOptIn(db, id, true);
    await resetAccount(db, id);
    await db.query(`insert into trades (user_id, symbol, side, product, quantity, price) values ($1, 'NASDAQ:AAPL', 'buy', 'delivery', 1, 100)`, [id]);
    expect((await loadBoard(db, id)).find((r) => r.userId === id)!.resets).toBe(1);
  });
});

describe("follows", () => {
  it("follows only opted-in traders, never yourself, with a cap", async () => {
    const me = await user("Me");
    const star = await user("Star");
    const hidden = await user("Hidden");
    await setLeaderboardOptIn(db, star, true);
    expect(await setFollow(db, me, me, true)).toMatchObject({ ok: false });
    expect(await setFollow(db, me, hidden, true)).toMatchObject({ ok: false });
    expect(await setFollow(db, me, "00000000-0000-4000-8000-00000000dead", true)).toMatchObject({ ok: false });
    expect(await setFollow(db, me, star, true)).toEqual({ ok: true });
    expect(await setFollow(db, me, star, true)).toEqual({ ok: true }); // idempotent
    const board = await loadBoard(db, me);
    expect(board.find((r) => r.userId === star)!.following).toBe(true);
    expect((await traderProfile(db, me, star))!.followers).toBe(1);
    await setFollow(db, me, star, false);
    expect((await traderProfile(db, me, star))!.followers).toBe(0);
  });
  it("stops at the follow limit", async () => {
    const me = await user("Collector");
    const ids: string[] = [];
    for (let i = 0; i < MAX_FOLLOWS + 1; i++) {
      const t = await user(`T${i}`, "USD", 0);
      await setLeaderboardOptIn(db, t, true);
      ids.push(t);
    }
    for (let i = 0; i < MAX_FOLLOWS; i++) expect(await setFollow(db, me, ids[i], true)).toEqual({ ok: true });
    expect(await setFollow(db, me, ids[MAX_FOLLOWS], true)).toMatchObject({ ok: false });
    expect(await setFollow(db, me, ids[0], true)).toEqual({ ok: true }); // already following is not a new follow
  });
});

describe("public profile", () => {
  it("hides people who did not opt in, but shows you yourself", async () => {
    const a = await user("Quiet");
    const b = await user("Viewer");
    expect(await traderProfile(db, b, a)).toBeNull();
    const own = await traderProfile(db, a, a);
    expect(own).toMatchObject({ isYou: true, onBoard: false });
    await setLeaderboardOptIn(db, a, true);
    const seen = await traderProfile(db, b, a);
    expect(seen).toMatchObject({ name: "Quiet", isYou: false, onBoard: true, trades: 1 });
    expect(seen).not.toHaveProperty("email");
    expect(Object.keys(seen!).some((k) => /cash|equity|position|holding/i.test(k))).toBe(false);
  });
  it("computes win rate from closed trades only", async () => {
    const id = await user("Stats", "USD", 4); // pnl: +10, -5, +10, -5
    await db.query(`insert into trades (user_id, symbol, side, product, quantity, price, realized_pnl) values ($1, 'NASDAQ:AAPL', 'buy', 'delivery', 1, 100, 0)`, [id]);
    await setLeaderboardOptIn(db, id, true);
    const p = (await traderProfile(db, id, id))!;
    expect(p).toMatchObject({ trades: 5, closedTrades: 4, winRatePct: 50 });
    const none = await user("NoClosed", "USD", 0);
    expect((await traderProfile(db, none, none))!.winRatePct).toBeNull();
  });
  it("returns null for an unknown id", async () => {
    const a = await user("Looker");
    expect(await traderProfile(db, a, "00000000-0000-4000-8000-00000000beef")).toBeNull();
  });
});

describe("contests (database)", () => {
  const wed = new Date("2026-12-09T10:00:00Z");
  it("needs the leaderboard opt-in and an open contest, and joins once", async () => {
    const id = await user("Joiner");
    expect(await joinContest(db, id, "w-20261207", wed, 100_000, 0)).toMatchObject({ ok: false });
    await setLeaderboardOptIn(db, id, true);
    expect(await joinContest(db, id, "w-20261130", wed, 100_000, 0)).toMatchObject({ ok: false, error: expect.stringContaining("ended") });
    expect(await joinContest(db, id, "w-20261208", wed, 100_000, 0)).toMatchObject({ ok: false });
    expect(await joinContest(db, id, "w-20261207", wed, 100_000, 0)).toEqual({ ok: true });
    expect(await joinContest(db, id, "w-20261207", wed, 100_000, 0)).toMatchObject({ ok: false, error: expect.stringContaining("already") });
  });
  it("ranks entries by return since joining and disqualifies a reset", async () => {
    const a = await user("CA");
    const b = await user("CB");
    for (const id of [a, b]) {
      await setLeaderboardOptIn(db, id, true);
      await joinContest(db, id, "m-202612", wed, 100_000, 0);
    }
    await setEquity(a, 103_000);
    await setEquity(b, 108_000);
    let rows = await loadContest(db, "m-202612", a);
    expect(rows.filter((r) => ["CA", "CB"].includes(r.name)).map((r) => [r.name, r.returnPct])).toEqual([
      ["CB", 8],
      ["CA", 3],
    ]);
    await resetAccount(db, b);
    rows = await loadContest(db, "m-202612", a);
    expect(rows.map((r) => r.name)).not.toContain("CB");
    expect((await loadContest(db, "m-202612", b)).find((r) => r.name === "CB")).toMatchObject({ disqualified: true });
  });
  it("hides entries of people who later turned the leaderboard off", async () => {
    const a = await user("Shy");
    const v = await user("Watcher");
    await setLeaderboardOptIn(db, a, true);
    await joinContest(db, a, "w-20261207", wed, 100_000, 0);
    expect((await loadContest(db, "w-20261207", v)).map((r) => r.name)).toContain("Shy");
    await setLeaderboardOptIn(db, a, false);
    expect((await loadContest(db, "w-20261207", v)).map((r) => r.name)).not.toContain("Shy");
  });
  it("saves the final equity once a contest has ended, a few entries per run", async () => {
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      const id = await user(`F${i}`);
      await setLeaderboardOptIn(db, id, true);
      await joinContest(db, id, "w-20261207", wed, 100_000, 0);
      ids.push(id);
    }
    const market = { now: () => new Date("2026-12-15T09:00:00Z"), getFxRates: async () => ({ USD: 1, INR: 0.011 }) } as unknown as MarketPort;
    const ctx: Ctx = { db, market };
    // Wallets start at 100,000 and this contest has no open positions, so equity is the cash balance.
    const first = await finaliseContests(ctx, 2);
    expect(first.finalised).toBe(2);
    expect(first.remaining).toBeGreaterThanOrEqual(1);
    let left = first.remaining;
    for (let i = 0; i < 10 && left > 0; i++) left = (await finaliseContests(ctx, 2)).remaining;
    expect(left).toBe(0);
    const rows = await db.query(`select final_equity, finalized_at from contest_entries where contest_key = 'w-20261207'`);
    expect(rows.every((r) => r.final_equity !== null && r.finalized_at !== null)).toBe(true);
    // Open contests are not touched.
    const open = await db.query(`select count(*) as c from contest_entries where contest_key = 'm-202612' and finalized_at is not null`);
    expect(Number(open[0].c)).toBe(0);
    expect(ids).toHaveLength(3);
  });
});
