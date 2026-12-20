import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { FxSessions } from "@/components/site/fx-sessions";
import { AdSenseScript } from "@/components/site/adsense";
import { JsonLd } from "@/components/site/json-ld";
import { EnglishOnlyNote, T } from "@/components/t";
import { buttonClass } from "@/components/ui";
import { CLASS_RULES } from "@/lib/engine/rules";
import type { MsgKey } from "@/lib/i18n";
import { delayMinutes } from "@/lib/market/hours";
import { CROSS_SPREAD_MULT, INSTRUMENTS } from "@/lib/market/instruments";
import { MARKETS, getMarket } from "@/lib/market/markets";
import type { Instrument } from "@/lib/market/types";
import { pageMeta } from "@/lib/seo";
import { SITE_URL } from "@/lib/site";

export const dynamicParams = false;

export function generateStaticParams() {
  return MARKETS.map((m) => ({ slug: m.slug }));
}

export async function generateMetadata({ params }: PageProps<"/markets/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const m = getMarket(slug);
  if (!m) return {};
  return pageMeta({
    title: `Practice ${m.phrase} trading with virtual money`,
    description: `${m.summary} Hours: ${m.hours}. Free paper trading with delayed real prices and no real money.`,
    path: `/markets/${m.slug}`,
  });
}

interface Group {
  key: string;
  title?: MsgKey;
  body?: MsgKey;
  items: Instrument[];
}

/** Forex is shown as majors, crosses and rupee pairs. Every other market is one list. */
function groupInstruments(cls: string, list: Instrument[]): Group[] {
  if (cls !== "forex") return [{ key: "all", items: list }];
  const defs: Array<[string, MsgKey, MsgKey]> = [
    ["Forex majors", "fx.group.majors", "fx.group.majorsBody"],
    ["Forex crosses", "fx.group.crosses", "fx.group.crossesBody"],
    ["Forex INR", "fx.group.inr", "fx.group.inrBody"],
  ];
  return defs.map(([sector, title, body]) => ({ key: sector, title, body, items: list.filter((i) => i.sector === sector) }));
}

export default async function MarketPage({ params }: PageProps<"/markets/[slug]">) {
  const { slug } = await params;
  const m = getMarket(slug);
  if (!m) notFound();

  const rules = CLASS_RULES[m.class];
  const list = INSTRUMENTS.filter((i) => i.class === m.class && i.tradable);
  const groups = groupInstruments(m.class, list);
  const delay = list[0] ? delayMinutes(list[0]) : 15;
  const marginOnly = !rules.products.includes("delivery");

  const facts: Array<[string, string]> = [
    ["site.market.hours", m.hours],
    ["site.market.delay", `${delay} minutes`],
    ["site.market.leverage", `Up to ${rules.leverage}x`],
    ["site.market.products", marginOnly ? "Margin only" : "Delivery and margin"],
  ];

  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-5 sm:pt-14">
      <AdSenseScript />
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "BreadcrumbList",
          itemListElement: [
            { "@type": "ListItem", position: 1, name: "Markets", item: `${SITE_URL}/markets` },
            { "@type": "ListItem", position: 2, name: m.title, item: `${SITE_URL}/markets/${m.slug}` },
          ],
        }}
      />
      <p className="text-sm">
        <Link href="/markets" className="text-muted hover:text-ink">
          <T k="site.markets.pageTitle" />
        </Link>
      </p>
      <h1 className="mt-2 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">Practice {m.phrase} trading</h1>
      <p className="mt-4 text-[17px] leading-relaxed text-muted">{m.summary}</p>
      <EnglishOnlyNote />

      <dl className="mt-8 grid gap-x-8 gap-y-4 rounded-lg border border-line bg-panel p-5 sm:grid-cols-2">
        {facts.map(([k, v]) => (
          <div key={k}>
            <dt className="text-[13px] text-muted">
              <T k={k as "site.market.hours"} />
            </dt>
            <dd className="mt-0.5 font-medium">{v}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 flex flex-col gap-4 text-[15px] leading-relaxed">
        {m.about.map((para) => (
          <p key={para}>{para}</p>
        ))}
        <p className="rounded-md border border-amber/60 bg-panel px-4 py-3">{m.watchFor}</p>
      </div>

      {m.class === "forex" && <FxSessions />}

      <h2 className="mt-10 text-xl font-semibold">
        <T k="site.market.instruments" /> <span className="num text-base font-normal text-faint">({list.length})</span>
      </h2>
      {groups.map((g) => (
        <section key={g.key} className="mt-5">
          {g.title && (
            <>
              <h3 className="text-[17px] font-semibold">
                <T k={g.title} /> <span className="num text-sm font-normal text-faint">({g.items.length})</span>
              </h3>
              {g.body && (
                <p className="mt-1 text-[14px] leading-relaxed text-muted">
                  <T k={g.body} vars={{ n: CROSS_SPREAD_MULT }} />
                </p>
              )}
            </>
          )}
          <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1 text-[15px] sm:grid-cols-2">
            {g.items.map((i) => (
              <li key={i.symbol} className="flex items-baseline justify-between gap-3 border-b border-line/60 py-1.5">
                <span className="font-medium">{i.ticker}</span>
                <span className="truncate text-muted">{i.name}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="mt-8">
        <Link href="/signup" className={buttonClass("primary", "lg")}>
          <T k="site.market.practice" />
        </Link>
      </div>
    </div>
  );
}
