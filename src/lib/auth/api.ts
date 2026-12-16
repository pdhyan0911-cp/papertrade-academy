import { getDb, type Db } from "../db";
import { getAccount } from "../engine/account";
import type { Account } from "../engine/types";
import { fail } from "../api";
import { rateLimit, sameOrigin } from "../rate-limit";
import { getSessionUser } from "./session";

type Guard = { ok: true; account: Account; db: Db } | { ok: false; response: Response };

/**
 * Every account API starts here: signed in, finished onboarding, same-origin for writes,
 * and not hammering the server.
 */
export async function guard(request: Request, opts: { write?: boolean; limit?: [max: number, windowMs: number] } = {}): Promise<Guard> {
  if (opts.write && !sameOrigin(request)) return { ok: false, response: fail(403, "Blocked: this request did not come from the site.") };
  const user = await getSessionUser();
  if (!user) return { ok: false, response: fail(401, "Log in to continue.") };
  const [max, windowMs] = opts.limit ?? [120, 60_000];
  if (!rateLimit(`${new URL(request.url).pathname}:${user.id}`, max, windowMs)) {
    return { ok: false, response: fail(429, "Too many requests. Wait a moment and try again.") };
  }
  const db = await getDb();
  const account = await getAccount(db, user.id);
  if (!account) return { ok: false, response: fail(409, "Finish setting up your account first.") };
  return { ok: true, account, db };
}
