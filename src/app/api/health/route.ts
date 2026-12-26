import { json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { supabaseConfigured } from "@/lib/auth/config";
import { dataMode, providerHealth } from "@/lib/market/service";
import { twelveConfigured } from "@/lib/market/providers/twelvedata";
import { isCovered } from "@/lib/market/holidays";

/** Public status check. Reveals nothing secret: only whether the database answers and the data mode. */
export async function GET() {
  let database = false;
  try {
    const db = await getDb();
    await db.query("select 1");
    database = true;
  } catch {
    database = false;
  }
  // "data-only" means account deletion removes trading data but cannot remove the login:
  // set SUPABASE_SERVICE_ROLE_KEY to fix that (the privacy policy promises both).
  const accountDeletion = supabaseConfigured() && !process.env.SUPABASE_SERVICE_ROLE_KEY ? "data-only" : "full";
  // False means the built-in holiday lists do not cover the current year yet, so holidays are not enforced.
  const today = new Date().toISOString().slice(0, 10);
  const holidayCalendars = { india: isCovered("IN", today), us: isCovered("US", today) };
  return json({ ok: database, database, marketData: dataMode(), providers: providerHealth(), twelveDataKey: twelveConfigured(), accountDeletion, holidayCalendars }, { status: database ? 200 : 503 });
}
