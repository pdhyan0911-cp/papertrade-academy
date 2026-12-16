import { NextResponse, type NextRequest } from "next/server";
import { safeNext, supabaseConfigured } from "@/lib/auth/config";
import { supabaseServer } from "@/lib/auth/supabase-server";

/** Finishes Google sign-in and email links by exchanging the one-time code for a session. */
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNext(searchParams.get("next"));

  if (code && supabaseConfigured()) {
    const supabase = await supabaseServer();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(`${origin}${next}`);
  }
  return NextResponse.redirect(`${origin}/login?error=link`);
}
