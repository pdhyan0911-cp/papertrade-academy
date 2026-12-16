import type { Metadata } from "next";
import { requireAccount } from "@/lib/auth/session";
import { Terminal } from "@/components/terminal/terminal";

export const metadata: Metadata = { title: "Terminal", robots: { index: false } };

export default async function AppHome() {
  const account = await requireAccount();
  return <Terminal displayName={account.displayName} currency={account.currency} />;
}
