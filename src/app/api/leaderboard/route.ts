import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { BOARD_LIMIT, isOptedIn, loadBoard, loadContest, parseContestKey, topWithYou } from "@/lib/engine/social";

const query = z.object({
  scope: z.enum(["all", "following"]).default("all"),
  contest: z.string().max(20).optional(),
});

/**
 * The leaderboard: everyone who opted in and has traded, ranked by return. `scope=following` keeps
 * only the people you follow (and you). `contest=<key>` returns that contest's standings instead.
 * Only a name, a return and simple counts are returned, never balances or holdings.
 */
export async function GET(request: Request) {
  const g = await guard(request, { limit: [60, 60_000] });
  if (!g.ok) return g.response;
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Check the scope and contest.");
  const optIn = await isOptedIn(g.db, g.account.id);
  const now = new Date();

  if (parsed.data.contest) {
    const contest = parseContestKey(parsed.data.contest, now);
    if (!contest) return fail(404, "Unknown contest.");
    const rows = await loadContest(g.db, contest.key, g.account.id);
    const ranked = rows.filter((r) => r.rank !== null);
    const you = rows.find((r) => r.isYou);
    const top = ranked.slice(0, BOARD_LIMIT);
    return json({ optIn, contest, rows: you && !top.includes(you) ? [...top, you] : top, total: ranked.length });
  }

  const board = await loadBoard(g.db, g.account.id);
  const list = parsed.data.scope === "following" ? board.filter((r) => r.following || r.isYou) : board;
  return json({ optIn, rows: topWithYou(list, BOARD_LIMIT), total: board.length });
}
