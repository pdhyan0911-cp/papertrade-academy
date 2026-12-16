import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { checkAlerts, listNotifications, markNotificationsRead } from "@/lib/engine/alerts";
import { liveCtx } from "@/lib/engine/port";

export async function GET(request: Request) {
  const g = await guard(request, { limit: [120, 60_000] });
  if (!g.ok) return g.response;
  // Someone with the terminal open should not have to wait for the scheduler.
  await checkAlerts(await liveCtx(), g.account.id).catch((err) => console.error("checkAlerts failed", err));
  return json(await listNotifications(g.db, g.account.id));
}

/** Marks everything read. */
export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [30, 60_000] });
  if (!g.ok) return g.response;
  const parsed = z.object({ read: z.literal("all") }).strict().safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Bad request.");
  await markNotificationsRead(g.db, g.account.id);
  return json({ ok: true });
}
