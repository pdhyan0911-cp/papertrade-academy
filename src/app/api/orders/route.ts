import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { listOrders } from "@/lib/engine/engine";

const query = z.object({ open: z.enum(["1", "0"]).optional(), limit: z.coerce.number().int().min(1).max(200).optional() });

export async function GET(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Bad query.");
  const orders = await listOrders(g.db, g.account.id, { open: parsed.data.open === "1", limit: parsed.data.limit ?? 100 });
  return json({ orders });
}
