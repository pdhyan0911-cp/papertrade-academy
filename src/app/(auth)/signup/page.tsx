import type { Metadata } from "next";
import { connection } from "next/server";
import { SignupForm } from "@/components/auth-forms";
import { Alert } from "@/components/ui";
import { devAuthAllowed, setupProblem, supabaseConfigured } from "@/lib/auth/config";

export const metadata: Metadata = {
  title: "Sign up free",
  description: "Create a free PaperTrade Academy account and start practicing with virtual money.",
};

export default async function SignupPage() {
  // Read env at request time. Without this the page is prerendered at build time and
  // freezes the "is login configured?" answer into the HTML.
  await connection();
  const problem = setupProblem();
  return (
    <div className="flex flex-col gap-4">
      {problem && <Alert tone="error">{problem}</Alert>}
      <SignupForm googleEnabled={supabaseConfigured()} devMode={devAuthAllowed()} />
    </div>
  );
}
