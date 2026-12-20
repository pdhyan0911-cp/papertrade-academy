import type { Metadata } from "next";
import Link from "next/link";
import { BackLink } from "@/components/learn/lesson-body";
import { PatternCard } from "@/components/learn/pattern-card";
import { QuizBest } from "@/components/learn/progress-widgets";
import { AdSenseScript } from "@/components/site/adsense";
import { T } from "@/components/t";
import { buttonClass } from "@/components/ui";
import { pageMeta } from "@/lib/seo";
import { PATTERNS, patternSlug } from "@/lib/learn/patterns";

export const metadata: Metadata = pageMeta({
  title: "Candlestick patterns: 24 patterns with examples",
  description:
    "Learn 24 candlestick patterns with drawn examples: doji, hammer, engulfing, harami, morning star and more. What each shows about buyers and sellers, how to confirm it, how it fails, and what research says about reliability.",
  path: "/learn/candlesticks",
});

const FAMILIES = [1, 2, 3] as const;

export default function PatternLibraryPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 pt-8 sm:px-5 sm:pt-12">
      <AdSenseScript />
      <BackLink href="/learn">
        <T k="learn.backToCourse" />
      </BackLink>
      <h1 className="mt-6 text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
        <T k="learn.patterns.title" />
      </h1>
      <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">
        <T k="learn.patterns.lead" />
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        <Link href="/learn/candlesticks/practice" className={buttonClass("primary")}>
          <T k="learn.patterns.practice" />
        </Link>
        <QuizBest quizKey="patterns" />
      </div>

      {FAMILIES.map((span) => (
        <section key={span} className="mt-10" aria-labelledby={`fam-${span}`}>
          <h2 id={`fam-${span}`} className="mb-3 text-xl font-semibold">
            <T k={`learn.family.${span}`} />
          </h2>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {PATTERNS.filter((p) => p.span === span).map((p) => (
              <PatternCard key={p.id} def={p} href={`/learn/candlesticks/${patternSlug(p.id)}`} />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
