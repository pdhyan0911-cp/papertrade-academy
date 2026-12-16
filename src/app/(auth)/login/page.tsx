import type { Metadata } from "next";
import { LoginForm } from "@/components/auth-forms";
import { Alert } from "@/components/ui";
import { devAuthAllowed, safeNext, setupProblem, supabaseConfigured } from "@/lib/auth/config";

export const metadata: Metadata = { title: "Log in", robots: { index: false } };

export default async function LoginPage(props: PageProps<"/login">) {
  const sp = await props.searchParams;
  const next = safeNext(Array.isArray(sp.next) ? sp.next[0] : sp.next);
  const error = Array.isArray(sp.error) ? sp.error[0] : sp.error;
  const problem = setupProblem();
  return (
    <div className="flex flex-col gap-4">
      {problem && <Alert tone="error">{problem}</Alert>}
      <LoginForm
        next={next}
        googleEnabled={supabaseConfigured()}
        magicEnabled={supabaseConfigured()}
        devMode={devAuthAllowed()}
        error={error}
      />
    </div>
  );
}
