import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { getPortfolio } from "@/lib/engine/engine";
import { liveCtx } from "@/lib/engine/port";
import { contestsAt, joinContest, myContestKeys } from "@/lib/engine/social";

const body = z.object({ key: z.string().min(3).max(20) }).strict();

/** This week's and this month's contests, plus the last finished ones, with whether you have joined. */
export async function GET(request: Request) {
  const g = await guard(request, { limit: [60, 60_000] });
  if (!g.ok) return g.response;
  const now = new Date();
  const list = contestsAt(now);
  const mine = await myContestKeys(g.db, g.account.id);
  const counts = await g.db.query(
    `select e.contest_key, count(*) as c
       from contest_entries e join profiles p on p.id = e.user_id
      where p.leaderboard_opt_in = true and e.contest_key = any($1::text[])
      group by e.contest_key`,
    [list.map((c) => c.key)],
  );
  const byKey = new Map(counts.map((r) => [String(r.contest_key), Number(r.c)]));
  return json({ contests: list.map((c) => ({ ...c, joined: mine.has(c.key), entrants: byKey.get(c.key) ?? 0 })) });
}

/** Join a contest that is running now. Your equity at this moment is your starting line. */
export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [10, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Pick a contest to join.");
  const ctx = await liveCtx();
  const pf = await getPortfolio(ctx, g.account.id);
  if (!pf) return fail(409, "Finish setting up your account first.");
  const result = await joinContest(g.db, g.account.id, parsed.data.key, ctx.market.now(), pf.funds.equity, g.account.resetCount);
  return result.ok ? json({ ok: true }) : fail(400, result.error);
}
