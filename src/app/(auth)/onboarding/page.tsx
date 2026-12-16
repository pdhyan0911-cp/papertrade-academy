import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { OnboardingForm } from "@/components/auth-forms";
import { getCurrentAccount, requireUser } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Set up your account", robots: { index: false } };

export default async function OnboardingPage() {
  const user = await requireUser("/onboarding");
  if (await getCurrentAccount()) redirect("/app");
  // A friendly starting display name from the email, without the domain.
  const local = user.email.split("@")[0].replace(/[^\p{L}\p{N}]+/gu, " ").trim().slice(0, 18);
  const defaultName = local.length >= 2 ? local : "Trader";
  return <OnboardingForm defaultName={defaultName} />;
}
