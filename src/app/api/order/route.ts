import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { liveCtx } from "@/lib/engine/port";
import { placeOrder } from "@/lib/engine/engine";

const price = z.number().finite().positive().max(1e12);
const body = z
  .object({
    symbol: z.string().min(3).max(60),
    side: z.enum(["buy", "sell"]),
    type: z.enum(["market", "limit", "stop", "stop_limit"]),
    product: z.enum(["delivery", "margin"]),
    quantity: z.number().finite().positive().max(1e12),
    limitPrice: price.nullish(),
    triggerPrice: price.nullish(),
    bracket: z.object({ target: price, stoploss: price }).nullish(),
  })
  .strict();

export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [30, 60_000] });
  if (!g.ok) return g.response;
  let raw: unknown;
  try {
    raw = await request.json();
  } catch {
    return fail(400, "Send the order as JSON.");
  }
  const parsed = body.safeParse(raw);
  if (!parsed.success) return fail(400, "That order is not valid. Check every field and try again.");
  try {
    const result = await placeOrder(await liveCtx(), g.account.id, parsed.data);
    // A rejected order is a normal answer (200 with ok:false) so the screen can show the reason.
    return json(result);
  } catch (err) {
    console.error("placeOrder failed", err);
    return fail(500, "Something went wrong placing the order. Nothing was changed. Try again.");
  }
}
