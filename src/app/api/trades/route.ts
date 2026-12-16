import { json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { listTrades } from "@/lib/engine/engine";

export async function GET(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  return json({ trades: await listTrades(g.db, g.account.id, 200) });
}
