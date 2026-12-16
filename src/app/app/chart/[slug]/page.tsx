import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PriceChart } from "@/components/chart/price-chart";
import { requireAccount } from "@/lib/auth/session";
import { getInstrumentBySlug } from "@/lib/market/instruments";
import { exchangeTimeZone } from "@/lib/market/hours";

export const metadata: Metadata = { title: "Chart", robots: { index: false } };

export default async function ChartPage(props: PageProps<"/app/chart/[slug]">) {
  await requireAccount();
  const { slug } = await props.params;
  const inst = getInstrumentBySlug(slug);
  if (!inst) notFound();
  return (
    <main className="flex h-dvh flex-col">
      <header className="flex items-center gap-3 border-b border-line px-3 py-2">
        <Link href="/app" className="text-sm text-muted hover:text-ink">
          ←
        </Link>
        <h1 className="text-sm font-semibold">
          {inst.name} <span className="font-normal text-muted">{inst.exchange}</span>
        </h1>
      </header>
      <PriceChart
        key={inst.symbol}
        symbol={inst.symbol}
        name={inst.ticker}
        decimals={inst.decimals}
        timeZone={exchangeTimeZone(inst.exchange)}
        className="flex-1"
      />
    </main>
  );
}
