import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { getDb } from "../db";
import { getAccount } from "../engine/account";
import type { Account } from "../engine/types";
import { DEV_COOKIE, devAuthAllowed, supabaseConfigured } from "./config";
import { devUserById, verifyDevToken } from "./dev";
import { supabaseServer } from "./supabase-server";

export interface SessionUser {
  id: string;
  email: string;
}

/** The signed-in user, or null. Memoized for the duration of one request. */
export const getSessionUser = cache(async (): Promise<SessionUser | null> => {
  // Always read cookies first. This marks every page that checks the session as
  // dynamic, even when no auth method is configured at build time.
  const store = await cookies();
  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user || !data.user.email) return null;
    return { id: data.user.id, email: data.user.email };
  }
  if (devAuthAllowed()) {
    const id = verifyDevToken(store.get(DEV_COOKIE)?.value);
    return id ? devUserById(id) : null;
  }
  return null;
});

/** For pages: redirects to the login page when nobody is signed in. */
export async function requireUser(next = "/app"): Promise<SessionUser> {
  const user = await getSessionUser();
  if (!user) redirect(`/login?next=${encodeURIComponent(next)}`);
  return user;
}

export const getCurrentAccount = cache(async (): Promise<Account | null> => {
  const user = await getSessionUser();
  if (!user) return null;
  return getAccount(await getDb(), user.id);
});

/** For pages inside the app: needs a signed-in user who finished onboarding. */
export async function requireAccount(next = "/app"): Promise<Account> {
  const user = await requireUser(next);
  const account = await getAccount(await getDb(), user.id);
  if (!account) redirect("/onboarding");
  return account;
}
