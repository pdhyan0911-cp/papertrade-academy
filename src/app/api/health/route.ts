import { json } from "@/lib/api";
import { getDb } from "@/lib/db";
import { supabaseConfigured } from "@/lib/auth/config";
import { dataMode } from "@/lib/market/service";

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
  return json({ ok: database, database, marketData: dataMode(), accountDeletion }, { status: database ? 200 : 503 });
}
