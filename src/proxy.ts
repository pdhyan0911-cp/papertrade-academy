import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEV_COOKIE, devAuthAllowed, supabaseConfigured } from "@/lib/auth/config";
import { verifyDevToken } from "@/lib/auth/dev";

const PROTECTED = ["/app", "/onboarding"];
const AUTH_PAGES = ["/login", "/signup"];

const matches = (path: string, bases: string[]) => bases.some((b) => path === b || path.startsWith(b + "/"));

/**
 * Keeps the Supabase session fresh and sends signed-out visitors to the login page.
 * This is a convenience layer only: every page and API route checks the session itself.
 */
export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  const needsAuth = matches(path, PROTECTED);
  const isAuthPage = matches(path, AUTH_PAGES);

  const toLogin = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = `?next=${encodeURIComponent(path + request.nextUrl.search)}`;
    return NextResponse.redirect(url);
  };
  const toApp = () => {
    const url = request.nextUrl.clone();
    url.pathname = "/app";
    url.search = "";
    return NextResponse.redirect(url);
  };

  if (supabaseConfigured()) {
    let response = NextResponse.next({ request });
    const supabase = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (list) => {
          for (const { name, value } of list) request.cookies.set(name, value);
          response = NextResponse.next({ request });
          for (const { name, value, options } of list) response.cookies.set(name, value, options);
        },
      },
    });
    const { data } = await supabase.auth.getUser();
    if (needsAuth && !data.user) return toLogin();
    if (isAuthPage && data.user) return toApp();
    return response;
  }

  if (devAuthAllowed()) {
    const signedIn = verifyDevToken(request.cookies.get(DEV_COOKIE)?.value) !== null;
    if (needsAuth && !signedIn) return toLogin();
    if (isAuthPage && signedIn) return toApp();
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/app/:path*", "/onboarding", "/login", "/signup"],
};
