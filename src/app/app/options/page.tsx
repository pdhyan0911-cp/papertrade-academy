import type { Metadata } from "next";
import { OptionsExplorer } from "@/components/options/options-explorer";
import { requireAccount } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Options explorer", robots: { index: false } };

export default async function OptionsPage() {
  const account = await requireAccount();
  return <OptionsExplorer currency={account.currency} />;
}
