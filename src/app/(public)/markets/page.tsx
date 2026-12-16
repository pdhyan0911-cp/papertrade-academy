import type { Metadata } from "next";
import Link from "next/link";
import { EnglishOnlyNote, T } from "@/components/t";
import { CLASS_RULES } from "@/lib/engine/rules";
import { delayMinutes } from "@/lib/market/hours";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { MARKETS } from "@/lib/market/markets";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Markets you can practice trading on",
  description:
    "Practice Indian stocks, US stocks, crypto, forex and commodities with virtual money. See each market's trading hours, price delay and leverage before you start.",
  path: "/markets",
});

export default function MarketsPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-5 sm:pt-14">
      <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
        <T k="site.markets.pageTitle" />
      </h1>
      <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">
        <T k="site.markets.pageLead" />
      </p>
      <EnglishOnlyNote />
      <ul className="mt-8 flex flex-col gap-3">
        {MARKETS.map((m) => {
          const count = INSTRUMENTS.filter((i) => i.class === m.class && i.tradable).length;
          const lev = CLASS_RULES[m.class].leverage;
          const sample = INSTRUMENTS.find((i) => i.class === m.class && i.tradable);
          return (
            <li key={m.slug}>
              <Link href={`/markets/${m.slug}`} className="block rounded-lg border border-line bg-panel p-4 hover:bg-raised">
                <span className="flex flex-wrap items-baseline justify-between gap-2">
                  <span className="text-lg font-semibold">{m.title}</span>
                  <span className="num text-[13px] text-faint">
                    {count} instruments · {sample ? delayMinutes(sample) : 15} min delay · up to {lev}x
                  </span>
                </span>
                <span className="mt-1 block text-[15px] text-muted">{m.summary}</span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
