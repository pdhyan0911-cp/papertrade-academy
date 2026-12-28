import { timingSafeEqual } from "node:crypto";
import { fail, json } from "@/lib/api";
import { checkAlerts } from "@/lib/engine/alerts";
import { processOpenOrders, settleExpiredContracts, squareOffMarginPositions } from "@/lib/engine/engine";
import { liveCtx } from "@/lib/engine/port";
import { finaliseContests } from "@/lib/engine/social";

function authorised(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret || secret.length < 16) return false;
  const header = request.headers.get("authorization") ?? "";
  const given = Buffer.from(header.startsWith("Bearer ") ? header.slice(7) : "");
  const want = Buffer.from(secret);
  return given.length === want.length && timingSafeEqual(given, want);
}

/**
 * Called every 5 minutes by the scheduler (a pg_cron job in Supabase, see supabase/scheduler.sql). It fills pending
 * orders that triggered while nobody was online and squares off leveraged equity positions
 * shortly before the close, settles expired options and futures, saves the final standings of finished contests, and checks price alerts. Guarded by CRON_SECRET.
 */
export async function GET(request: Request) {
  if (!process.env.CRON_SECRET) return fail(503, "The scheduler is not configured on this server.");
  if (!authorised(request)) return fail(401, "Unauthorised.");
  try {
    const ctx = await liveCtx();
    const orders = await processOpenOrders(ctx);
    const squareOff = await squareOffMarginPositions(ctx);
    const expiries = await settleExpiredContracts(ctx);
    const alerts = await checkAlerts(ctx);
    const contests = await finaliseContests(ctx);
    return json({ ok: true, orders, squareOff, expiries, alerts, contests, at: new Date().toISOString() });
  } catch (err) {
    console.error("cron failed", err);
    return fail(500, "Processing failed.");
  }
}
