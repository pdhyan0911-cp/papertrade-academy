import { z } from "zod";
import { fail, json } from "@/lib/api";
import { guard } from "@/lib/auth/api";
import { resetAccount } from "@/lib/engine/account";

const body = z.object({ confirm: z.literal("RESET") }).strict();

export async function POST(request: Request) {
  const g = await guard(request, { write: true, limit: [5, 60_000] });
  if (!g.ok) return g.response;
  const parsed = body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return fail(400, 'Type "RESET" to confirm.');
  await resetAccount(g.db, g.account.id);
  return json({ ok: true });
}
