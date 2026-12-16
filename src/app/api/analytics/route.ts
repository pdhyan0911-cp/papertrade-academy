import { json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { getAnalytics } from "@/lib/engine/analytics";

export async function GET(request: Request) {
  const g = await guard(request, { limit: [30, 60_000] });
  if (!g.ok) return g.response;
  return json(await getAnalytics(g.db, g.account.id));
}
