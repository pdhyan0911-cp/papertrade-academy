import type { Metadata } from "next";
import Link from "next/link";
import { OrderSlip } from "@/components/site/order-slip";
import { JsonLd } from "@/components/site/json-ld";
import { T } from "@/components/t";
import { buttonClass } from "@/components/ui";
import { CHART_TYPES, DRAWING_KINDS } from "@/components/chart/model";
import { INDICATORS } from "@/lib/indicators/catalog";
import { LESSONS } from "@/lib/learn/curriculum";
import { PATTERNS } from "@/lib/learn/patterns";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { MARKETS } from "@/lib/market/markets";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const metadata: Metadata = {
  title: { absolute: "PaperTrade Academy: practice trading with virtual money" },
  description:
    "Free paper trading simulator and trading course. Practice Indian stocks, US stocks, crypto, forex and commodities with ₹10,00,000 or $100,000 of virtual money on delayed real prices.",
  alternates: { canonical: "/" },
};

const REAL = ["site.real.yes1", "site.real.yes2", "site.real.yes3", "site.real.yes4"] as const;
const SIM = ["site.real.no1", "site.real.no2", "site.real.no3", "site.real.no4"] as const;

export default function HomePage() {
  const tradable = INSTRUMENTS.filter((i) => i.tradable).length;
  const vars = {
    charts: CHART_TYPES.length,
    indicators: INDICATORS.length,
    tools: DRAWING_KINDS.length,
    lessons: LESSONS.length,
    patterns: PATTERNS.length,
    n: tradable,
  };

  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@graph": [
            { "@type": "WebSite", name: SITE_NAME, url: SITE_URL, inLanguage: ["en", "hi"] },
            {
              "@type": "WebApplication",
              name: SITE_NAME,
              url: SITE_URL,
              applicationCategory: "EducationalApplication",
              operatingSystem: "Any (web browser)",
              description: "A paper trading simulator with a free trading course. All money is virtual.",
              offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
            },
          ],
        }}
      />

      <section className="mx-auto grid max-w-5xl items-center gap-12 px-4 pb-8 pt-10 sm:px-5 sm:pt-16 lg:grid-cols-[1.15fr_1fr] lg:gap-10">
        <div>
          <h1 className="max-w-xl text-[34px] font-semibold leading-[1.1] tracking-tight sm:text-5xl">
            <T k="site.hero.title" />
          </h1>
          <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-muted">
            <T k="site.hero.lead" />
          </p>
          <div className="mt-7 flex flex-wrap gap-2">
            <Link href="/signup" className={buttonClass("primary", "lg")}>
              <T k="site.hero.start" />
            </Link>
            <Link href="/learn" className={buttonClass("secondary", "lg")}>
              <T k="site.hero.learn" />
            </Link>
          </div>
          <p className="mt-4 max-w-md text-[13px] text-faint">
            <T k="site.hero.note" />
          </p>
        </div>
        <OrderSlip />
      </section>

      <section className="mx-auto mt-16 max-w-5xl px-4 sm:px-5" aria-labelledby="real-heading">
        <h2 id="real-heading" className="text-2xl font-semibold tracking-tight">
          <T k="site.real.title" />
        </h2>
        <p className="mt-2 max-w-2xl text-muted">
          <T k="site.real.lead" />
        </p>
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <div className="rounded-lg border border-line bg-panel p-5">
            <h3 className="font-semibold">
              <T k="site.real.yes" />
            </h3>
            <ul className="mt-3 flex flex-col gap-3 text-[15px] leading-relaxed">
              {REAL.map((k) => (
                <li key={k}>
                  <T k={k} />
                </li>
              ))}
            </ul>
          </div>
          <div className="rounded-lg border border-amber/60 bg-panel p-5">
            <h3 className="font-semibold text-amber">
              <T k="site.real.no" />
            </h3>
            <ul className="mt-3 flex flex-col gap-3 text-[15px] leading-relaxed">
              {SIM.map((k) => (
                <li key={k}>
                  <T k={k} />
                </li>
              ))}
            </ul>
          </div>
        </div>
        <p className="mt-4 text-[13px] text-muted">
          <T k="site.real.demo" />
        </p>
      </section>

      <section className="mx-auto mt-16 max-w-5xl px-4 sm:px-5" aria-labelledby="inside-heading">
        <h2 id="inside-heading" className="text-2xl font-semibold tracking-tight">
          <T k="site.inside.title" />
        </h2>
        <div className="mt-6 grid gap-x-10 gap-y-8 sm:grid-cols-2">
          {(
            [
              ["site.inside.terminal", "site.inside.terminalBody"],
              ["site.inside.charts", "site.inside.chartsBody"],
              ["site.inside.learn", "site.inside.learnBody"],
              ["site.inside.review", "site.inside.reviewBody"],
              ["site.inside.scan", "site.inside.scanBody"],
              ["site.inside.markets", "site.inside.marketsBody"],
            ] as const
          ).map(([title, body]) => (
            <div key={title}>
              <h3 className="text-lg font-semibold">
                <T k={title} vars={vars} />
              </h3>
              <p className="mt-1.5 text-[15px] leading-relaxed text-muted">
                <T k={body} vars={vars} />
              </p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto mt-16 max-w-5xl px-4 sm:px-5" aria-labelledby="odds-heading">
        <aside className="rounded-lg border border-amber/60 bg-panel p-5 sm:p-6">
          <h2 id="odds-heading" className="text-xl font-semibold text-amber">
            <T k="site.odds.title" />
          </h2>
          <p className="mt-2 max-w-3xl text-[15px] leading-relaxed">
            <T k="site.odds.body" />
          </p>
          <Link href="/risk-disclosure" className="mt-3 inline-block text-sm font-medium text-accent hover:underline">
            <T k="site.odds.link" />
          </Link>
        </aside>
      </section>

      <section className="mx-auto mt-16 max-w-5xl px-4 sm:px-5" aria-labelledby="markets-heading">
        <h2 id="markets-heading" className="text-2xl font-semibold tracking-tight">
          <T k="site.markets.title" />
        </h2>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {MARKETS.map((m) => (
            <li key={m.slug}>
              <Link href={`/markets/${m.slug}`} className="block h-full rounded-lg border border-line bg-panel p-4 hover:bg-raised">
                <span className="font-semibold">{m.title}</span>
                <span className="mt-1 block text-[14px] leading-snug text-muted">{m.summary}</span>
              </Link>
            </li>
          ))}
          <li>
            <Link href="/markets" className="flex h-full items-center rounded-lg border border-dashed border-line p-4 text-sm font-medium text-accent hover:bg-raised">
              <T k="site.markets.more" />
            </Link>
          </li>
        </ul>
      </section>

      <section className="mx-auto mt-16 max-w-5xl px-4 sm:px-5">
        <div className="rounded-lg border border-line bg-raised px-5 py-8 text-center sm:px-8">
          <h2 className="mx-auto max-w-xl text-2xl font-semibold leading-snug tracking-tight">
            <T k="site.cta.title" />
          </h2>
          <p className="mx-auto mt-2 max-w-lg text-muted">
            <T k="site.cta.body" />
          </p>
          <Link href="/signup" className={buttonClass("primary", "lg", "mt-5")}>
            <T k="site.cta.button" />
          </Link>
        </div>
      </section>
    </>
  );
}
