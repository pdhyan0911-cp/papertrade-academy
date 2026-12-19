import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { setLeaderboardOptIn } from "@/lib/engine/social";

const body = z.object({ optIn: z.boolean() }).strict();

/** Turn your public leaderboard entry on or off. It is off until you turn it on. */
export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [20, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Send optIn as true or false.");
  await setLeaderboardOptIn(g.db, g.account.id, parsed.data.optIn);
  return json({ ok: true, optIn: parsed.data.optIn });
}
