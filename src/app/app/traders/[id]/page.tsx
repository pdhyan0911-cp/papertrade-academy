import type { Metadata } from "next";
import { z } from "zod";
import { TraderProfileView } from "@/components/social/trader-profile";
import { requireAccount } from "@/lib/auth/session";
import { getDb } from "@/lib/db";
import { traderProfile } from "@/lib/engine/social";

export const metadata: Metadata = { title: "Trader profile", robots: { index: false } };

export default async function TraderPage({ params }: PageProps<"/app/traders/[id]">) {
  const account = await requireAccount();
  const { id } = await params;
  const valid = z.string().uuid().safeParse(id);
  const profile = valid.success ? await traderProfile(await getDb(), account.id, valid.data) : null;
  return <TraderProfileView profile={profile} />;
}
