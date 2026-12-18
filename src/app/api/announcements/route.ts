import { json } from "@/lib/api";
import { announcements } from "@/lib/announcements";

/**
 * Latest official press releases from the Federal Reserve, the RBI and SEBI. Public, read-only, and shared:
 * the server caches each feed for 15 minutes, so visitors never cause more than a few fetches an hour.
 */
export async function GET() {
  const result = await announcements().get();
  return json(result, { cache: "public, s-maxage=300, stale-while-revalidate=600" });
}
