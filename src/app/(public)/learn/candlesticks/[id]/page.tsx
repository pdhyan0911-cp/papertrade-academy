import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { BackLink } from "@/components/learn/lesson-body";
import { BiasTag, PatternCard } from "@/components/learn/pattern-card";
import { CandleIllustration } from "@/components/learn/candle-illustration";
import { AdSenseScript } from "@/components/site/adsense";
import { JsonLd } from "@/components/site/json-ld";
import { T } from "@/components/t";
import { buttonClass } from "@/components/ui";
import type { MsgKey } from "@/lib/i18n";
import { articleLd, breadcrumbLd, graph, pageMeta } from "@/lib/seo";
import { PATTERNS, patternFromSlug, patternSlug } from "@/lib/learn/patterns";

export const dynamicParams = false;

export function generateStaticParams() {
  return PATTERNS.map((p) => ({ id: patternSlug(p.id) }));
}

export async function generateMetadata(props: PageProps<"/learn/candlesticks/[id]">): Promise<Metadata> {
  const { id } = await props.params;
  const def = patternFromSlug(id);
  if (!def) return {};
  return pageMeta({
    title: `${def.name} candlestick pattern`,
    description: `${def.summary} How to confirm it, how it fails, and what research says about its reliability.`,
    path: `/learn/candlesticks/${patternSlug(def.id)}`,
  });
}

const LESSON_FOR_SPAN = { 1: "single-candle-patterns", 2: "two-candle-patterns", 3: "three-candle-patterns" } as const;

export default async function PatternPage(props: PageProps<"/learn/candlesticks/[id]">) {
  const { id } = await props.params;
  const def = patternFromSlug(id);
  if (!def) notFound();
  const from = def.exampleAt - (def.span - 1);
  const lessonSlug = ["hammer", "hanging_man", "inverted_hammer", "shooting_star"].includes(def.id) ? "rejection-candles" : LESSON_FOR_SPAN[def.span];
  const related = PATTERNS.filter((p) => p.id !== def.id && p.span === def.span && (p.bias === def.bias || p.bias === "neutral")).slice(0, 2);
  const ctxKey: MsgKey = def.context === "up" ? "learn.context.up" : def.context === "down" ? "learn.context.down" : "learn.context.any";

  const sections: Array<[MsgKey, string]> = [
    ["learn.pattern.psychology", def.psychology],
    ["learn.pattern.confirm", def.confirm],
    ["learn.pattern.trap", def.trap],
  ];

  return (
    <article className="mx-auto max-w-2xl px-4 pt-8 sm:px-5 sm:pt-12">
      <AdSenseScript />
      <JsonLd
        data={graph(
          articleLd({
            title: `${def.name} candlestick pattern`,
            description: def.summary,
            path: `/learn/candlesticks/${patternSlug(def.id)}`,
            section: "Candlestick patterns",
          }),
          breadcrumbLd([
            { name: "Course", path: "/learn" },
            { name: "Candlestick patterns", path: "/learn/candlesticks" },
            { name: def.name, path: `/learn/candlesticks/${patternSlug(def.id)}` },
          ]),
        )}
      />
      <BackLink href="/learn/candlesticks">
        <T k="learn.patterns.title" />
      </BackLink>
      <div className="mt-6 flex flex-wrap items-center gap-3">
        <h1 className="text-3xl font-semibold leading-tight tracking-tight">{def.name}</h1>
        <BiasTag bias={def.bias} />
      </div>
      <p className="mt-3 text-[17px] leading-relaxed text-muted">{def.summary}</p>
      <p className="mt-2 text-[13px] text-faint">
        <T k={`learn.family.${def.span}`} /> · <T k="learn.pattern.context" />: <T k={ctxKey} />
      </p>

      <figure className="mt-6 rounded-lg border border-line bg-panel p-3">
        <CandleIllustration candles={def.example} highlight={[from, def.exampleAt]} label={`${def.name}: example chart. The highlighted candles form the pattern.`} height={190} />
      </figure>

      <div className="mt-8 flex flex-col gap-6 text-[16px] leading-[1.7]">
        <section>
          <h2 className="mb-2 text-lg font-semibold">
            <T k="learn.pattern.anatomy" />
          </h2>
          <ul className="flex list-disc flex-col gap-1.5 pl-5 marker:text-faint">
            {def.anatomy.map((a) => (
              <li key={a}>{a}</li>
            ))}
          </ul>
        </section>
        {sections.map(([key, text]) => (
          <section key={key}>
            <h2 className="mb-2 text-lg font-semibold">
              <T k={key} />
            </h2>
            <p>{text}</p>
          </section>
        ))}
        <aside className="rounded-md border-l-4 border-amber bg-panel px-4 py-3 text-[15px] leading-relaxed">
          <p className="font-semibold">
            <T k="learn.pattern.reliability" />
          </p>
          <p className="mt-1 text-muted">
            <T k="learn.pattern.reliabilityBody" />
          </p>
        </aside>
      </div>

      <div className="mt-8 flex flex-wrap gap-2">
        <Link href={`/learn/${lessonSlug}`} className={buttonClass("secondary")}>
          <T k="learn.pattern.lesson" />
        </Link>
        <Link href="/learn/candlesticks/practice" className={buttonClass("primary")}>
          <T k="learn.patterns.practice" />
        </Link>
      </div>

      {related.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-lg font-semibold">
            <T k="learn.pattern.related" />
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {related.map((p) => (
              <PatternCard key={p.id} def={p} href={`/learn/candlesticks/${patternSlug(p.id)}`} />
            ))}
          </div>
        </section>
      )}
    </article>
  );
}
