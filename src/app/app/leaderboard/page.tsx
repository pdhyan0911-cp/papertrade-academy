import type { Metadata } from "next";
import { Leaderboard } from "@/components/social/leaderboard";
import { requireAccount } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { isOptedIn } from "@/lib/engine/social";

export const metadata: Metadata = { title: "Leaderboard", robots: { index: false } };

export default async function LeaderboardPage() {
  const account = await requireAccount();
  const optIn = await isOptedIn(await getDb(), account.id);
  return <Leaderboard initialOptIn={optIn} />;
}
