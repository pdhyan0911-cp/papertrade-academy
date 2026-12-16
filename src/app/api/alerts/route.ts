import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { checkAlerts, createAlert, listAlerts } from "@/lib/engine/alerts";
import { liveCtx } from "@/lib/engine/port";

const body = z
  .object({
    symbol: z.string().min(3).max(40),
    condition: z.enum(["above", "below"]),
    price: z.number().positive().max(1e12),
  })
  .strict();

/** Your alerts. Active ones are checked against the latest delayed prices first. */
export async function GET(request: Request) {
  const g = await guard(request, { limit: [90, 60_000] });
  if (!g.ok) return g.response;
  const ctx = await liveCtx();
  await checkAlerts(ctx, g.account.id).catch((err) => console.error("checkAlerts failed", err));
  return json({ alerts: await listAlerts(g.db, g.account.id) });
}

export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [30, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Pick an instrument, a direction and a price above zero.");
  const result = await createAlert(g.db, g.account.id, parsed.data);
  return json(result, { status: result.ok ? 200 : 400 });
}
