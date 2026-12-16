import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { cancelOrder } from "@/lib/engine/engine";
import { liveCtx } from "@/lib/engine/port";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function DELETE(request: Request, ctx: RouteContext<"/api/orders/[id]">) {
  const g = await guard(request, { write: true, limit: [60, 60_000] });
  if (!g.ok) return g.response;
  const { id } = await ctx.params;
  if (!UUID.test(id)) return fail(400, "Bad order id.");
  const result = await cancelOrder(await liveCtx(), g.account.id, id);
  return json(result);
}
