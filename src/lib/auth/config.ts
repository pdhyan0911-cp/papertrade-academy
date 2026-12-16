export const DEV_COOKIE = "pt_dev";

export function supabaseConfigured(): boolean {
  return Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
}

/** Built-in email+password login on a local database. Never on in real production. */
export function devAuthAllowed(): boolean {
  if (supabaseConfigured()) return false;
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_DEV_MODE === "1";
}

/** A human-readable reason the server cannot run yet, or null when it is ready. */
export function setupProblem(): string | null {
  if (supabaseConfigured()) {
    if (!process.env.DATABASE_URL) {
      return "Supabase login is configured but DATABASE_URL is missing. Add the Supabase database connection string.";
    }
    return null;
  }
  if (devAuthAllowed()) return null;
  return "This server is not configured yet. Set NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY and DATABASE_URL.";
}

/** Only allow same-site relative redirects. */
export function safeNext(next: unknown, fallback = "/app"): string {
  if (typeof next !== "string") return fallback;
  if (!next.startsWith("/") || next.startsWith("//") || next.includes("\\")) return fallback;
  return next;
}
