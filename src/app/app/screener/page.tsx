import type { Metadata } from "next";
import { Screener } from "@/components/screener/screener";
import { requireAccount } from "@/lib/auth/session";

export const metadata: Metadata = { title: "Screener and heatmap", robots: { index: false } };

export default async function ScreenerPage() {
  await requireAccount();
  return <Screener />;
}
