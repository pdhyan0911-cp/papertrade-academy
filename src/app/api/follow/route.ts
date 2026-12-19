import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { setFollow } from "@/lib/engine/social";

const body = z.object({ userId: z.string().uuid(), follow: z.boolean() }).strict();

/** Follow or unfollow a trader who is on the leaderboard. Following only filters the board; it shares nothing. */
export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [40, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Send a trader id and follow as true or false.");
  const result = await setFollow(g.db, g.account.id, parsed.data.userId, parsed.data.follow);
  return result.ok ? json({ ok: true }) : fail(400, result.error);
}
