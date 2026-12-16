import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { cancelAlert } from "@/lib/engine/alerts";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(request: Request, ctx: RouteContext<"/api/alerts/[id]">) {
  const g = await guard(request, { write: true, limit: [60, 60_000] });
  if (!g.ok) return g.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Bad alert id.");
  const ok = await cancelAlert(g.db, g.account.id, id);
  return ok ? json({ ok: true }) : fail(404, "That alert is not active.");
}
