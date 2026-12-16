import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { getPortfolio, processOpenOrders } from "@/lib/engine/engine";
import { liveCtx } from "@/lib/engine/port";

/**
 * Funds, positions and holdings. Open orders are checked first, so a limit order that
 * triggered while you were away shows up as filled the moment you come back.
 */
export async function GET(request: Request) {
  const g = await guard(request, { limit: [90, 60_000] });
  if (!g.ok) return g.response;
  try {
    const ctx = await liveCtx();
    const processed = await processOpenOrders(ctx, { userId: g.account.id }).catch((err) => {
      console.error("processOpenOrders failed", err);
      return null;
    });
    const portfolio = await getPortfolio(ctx, g.account.id);
    if (!portfolio) return fail(409, "Finish setting up your account first.");
    return json({ ...portfolio, processed });
  } catch (err) {
    console.error("portfolio failed", err);
    return fail(503, "Could not load your portfolio. Try again in a moment.");
  }
}
