import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { addToWatchlist, getWatchlist, removeFromWatchlist } from "@/lib/engine/account";
import { DEFAULT_WATCHLIST, getInstrument } from "@/lib/market/instruments";

const body = z.object({ symbol: z.string().min(3).max(40), list: z.number().int().min(1).max(5).default(1) }).strict();

export async function GET(request: Request) {
  const g = await guard(request);
  if (!g.ok) return g.response;
  let symbols = await getWatchlist(g.db, g.account.id, 1);
  // First visit: start with a sensible spread of markets so the screen is not empty.
  if (symbols.length === 0) {
    const seeded = await g.db.query<{ n: unknown }>(`select count(*) as n from watchlist_items where user_id = $1`, [g.account.id]);
    if (Number(seeded[0].n) === 0) {
      for (const s of DEFAULT_WATCHLIST) await addToWatchlist(g.db, g.account.id, 1, s);
      symbols = await getWatchlist(g.db, g.account.id, 1);
    }
  }
  return json({ symbols });
}

export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [60, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success || !getInstrument(parsed.data.symbol)) return fail(400, "Unknown instrument.");
  const ok = await addToWatchlist(g.db, g.account.id, parsed.data.list, parsed.data.symbol);
  if (!ok) return fail(409, "Your watchlist is full (50 items).");
  return json({ ok: true });
}

export async function DELETE(request: Request) {
  const g = await guard(request, { write: true, limit: [60, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, "Bad request.");
  await removeFromWatchlist(g.db, g.account.id, parsed.data.list, parsed.data.symbol);
  return json({ ok: true });
}
