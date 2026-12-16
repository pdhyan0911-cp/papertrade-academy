"use server";

import { createClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getDb } from "../db";
import { createAccount, resetAccount, validDisplayName } from "../engine/account";
import { DEV_COOKIE, devAuthAllowed, safeNext, setupProblem, supabaseConfigured } from "./config";
import { createDevToken, devSignIn, devSignUp } from "./dev";
import { getSessionUser, requireAccount, requireUser } from "./session";
import { supabaseServer } from "./supabase-server";

/**
 * `email` and `displayName` are echoed back so the form can refill them: React 19
 * clears uncontrolled inputs after every form action, including failed ones.
 */
export type FormState = { error?: string; message?: string; email?: string; displayName?: string } | null;

function emailOf(fd: FormData): string {
  return String(fd.get("email") ?? "").trim().toLowerCase().slice(0, 254);
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function readCredentials(fd: FormData): { email: string; password: string } | { error: string } {
  const email = String(fd.get("email") ?? "").trim().toLowerCase();
  const password = String(fd.get("password") ?? "");
  if (!EMAIL.test(email) || email.length > 254) return { error: "Enter a valid email address." };
  if (password.length < 8) return { error: "Use at least 8 characters for your password." };
  if (password.length > 72) return { error: "Passwords can be at most 72 characters." };
  return { email, password };
}

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "Email or password is incorrect.";
  if (m.includes("not confirmed")) return "Confirm your email first. Check your inbox for the link.";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many attempts. Wait a few minutes and try again.";
  if (m.includes("already registered")) return "An account with this email already exists. Try logging in.";
  if (m.includes("password")) return "That password is not accepted. Try a longer one.";
  return "Something went wrong. Please try again.";
}

async function siteUrl(): Promise<string> {
  const env = process.env.NEXT_PUBLIC_SITE_URL;
  if (env) return env.replace(/\/$/, "");
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "localhost:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

async function setDevSession(userId: string) {
  const store = await cookies();
  store.set(DEV_COOKIE, createDevToken(userId), {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 30 * 24 * 3600,
  });
}

export async function signUpAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = emailOf(fd);
  const problem = setupProblem();
  if (problem) return { error: problem, email };
  const creds = readCredentials(fd);
  if ("error" in creds) return { error: creds.error, email };

  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    const { data, error } = await supabase.auth.signUp({
      email: creds.email,
      password: creds.password,
      options: { emailRedirectTo: `${await siteUrl()}/auth/callback?next=/onboarding` },
    });
    if (error) return { error: friendly(error.message), email };
    if (!data.session) return { message: "Check your email to confirm your account, then log in.", email };
    redirect("/onboarding");
  }

  try {
    const user = await devSignUp(creds.email, creds.password);
    await setDevSession(user.id);
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not create the account.", email };
  }
  redirect("/onboarding");
}

export async function signInAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const email = emailOf(fd);
  const problem = setupProblem();
  if (problem) return { error: problem, email };
  const creds = readCredentials(fd);
  if ("error" in creds) return { error: "Email or password is incorrect.", email };
  const next = safeNext(fd.get("next"));

  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.signInWithPassword(creds);
    if (error) return { error: friendly(error.message), email };
    redirect(next);
  }

  const user = await devSignIn(creds.email, creds.password);
  if (!user) return { error: "Email or password is incorrect.", email };
  await setDevSession(user.id);
  redirect(next);
}

export async function magicLinkAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const problem = setupProblem();
  if (problem) return { error: problem };
  if (!supabaseConfigured()) return { error: "Email links need Supabase. Use your password in local development." };
  const email = emailOf(fd);
  if (!EMAIL.test(email)) return { error: "Enter a valid email address.", email };
  const next = safeNext(fd.get("next"));
  const supabase = await supabaseServer();
  const { error } = await supabase.auth.signInWithOtp({
    email,
    options: { emailRedirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) return { error: friendly(error.message), email };
  return { message: "Check your email for a sign-in link.", email };
}

export async function googleAction(fd: FormData): Promise<void> {
  if (!supabaseConfigured()) redirect("/login");
  const next = safeNext(fd.get("next"));
  const supabase = await supabaseServer();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await siteUrl()}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error || !data.url) redirect("/login?error=google");
  redirect(data.url);
}

export async function signOutAction(): Promise<void> {
  if (supabaseConfigured()) {
    const supabase = await supabaseServer();
    await supabase.auth.signOut();
  } else {
    (await cookies()).delete(DEV_COOKIE);
  }
  redirect("/");
}

export async function completeOnboardingAction(_prev: FormState, fd: FormData): Promise<FormState> {
  const user = await requireUser("/onboarding");
  const displayName = String(fd.get("displayName") ?? "").trim();
  const currency = String(fd.get("currency") ?? "");
  if (!validDisplayName(displayName)) {
    return { error: "Display name must be 2 to 24 characters: letters, numbers, spaces, dots, dashes or underscores.", displayName };
  }
  if (currency !== "USD" && currency !== "INR") return { error: "Choose a wallet currency.", displayName };
  if (fd.get("age18") !== "on") return { error: "You must be 18 or older to use PaperTrade Academy.", displayName };
  if (fd.get("terms") !== "on") return { error: "Accept the Terms and Privacy Policy to continue.", displayName };

  const locale = (await cookies()).get("pt_locale")?.value === "hi" ? "hi" : "en";
  try {
    await createAccount(await getDb(), { id: user.id, email: user.email, displayName, currency, locale });
  } catch (err) {
    return { error: err instanceof Error ? err.message : "Could not create your account.", displayName };
  }
  redirect("/app");
}

export async function resetAccountAction(): Promise<FormState> {
  const account = await requireAccount();
  await resetAccount(await getDb(), account.id);
  revalidatePath("/app", "layout");
  return { message: "Your paper account was reset." };
}

/** Right to erasure: removes all trading data, then the login itself. */
export async function deleteAccountAction(): Promise<FormState> {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  const db = await getDb();
  await db.query(`delete from profiles where id = $1`, [user.id]); // cascades to every table

  if (supabaseConfigured()) {
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (key) {
      const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, { auth: { persistSession: false } });
      await admin.auth.admin.deleteUser(user.id);
    }
    const supabase = await supabaseServer();
    await supabase.auth.signOut();
  } else if (devAuthAllowed()) {
    await db.query(`delete from dev_users where id = $1`, [user.id]);
    (await cookies()).delete(DEV_COOKIE);
  }
  redirect("/?deleted=1");
}

/** Form wrapper: refuses unless the typed confirmation word is exactly DELETE. */
export async function deleteAccountFormAction(formData: FormData): Promise<void> {
  if (formData.get("confirm") !== "DELETE") return;
  await deleteAccountAction();
}
