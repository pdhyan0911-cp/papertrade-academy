import type { Metadata } from "next";
import Link from "next/link";
import { LEVELS, LESSONS, lessonsInLevel, totalMinutes } from "@/lib/learn/curriculum";
import { PATTERNS } from "@/lib/learn/patterns";
import { LessonTick, LevelProgress, QuizBest } from "@/components/learn/progress-widgets";
import { EnglishOnlyNote, T } from "@/components/t";
import { JsonLd } from "@/components/site/json-ld";
import { courseLd, graph, pageMeta } from "@/lib/seo";
import { buttonClass } from "@/components/ui";

export const metadata: Metadata = pageMeta({
  title: "Learn trading from zero to advanced",
  description:
    "Free trading course in six levels: how markets work, reading charts, 24 candlestick patterns, indicators, risk management and options basics. Original lessons, quizzes and honest odds.",
  path: "/learn",
});

export default function LearnPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 pt-10 sm:px-5 sm:pt-14">
      <JsonLd
        data={graph(
          courseLd({
            name: "Learn trading from zero to advanced",
            description: "A free beginner trading course in six levels: how markets work, charts, candlestick patterns, indicators, risk management and options basics.",
            path: "/learn",
          }),
        )}
      />
      <h1 className="text-3xl font-semibold leading-tight tracking-tight sm:text-4xl">
        <T k="learn.title" />
      </h1>
      <p className="mt-4 max-w-2xl text-[17px] leading-relaxed text-muted">
        <T k="learn.lead" />
      </p>
      <p className="num mt-3 text-[13px] text-faint">
        <T k="learn.stats" vars={{ lessons: LESSONS.length, hours: Math.round((totalMinutes() / 60) * 10) / 10, patterns: PATTERNS.length }} />
      </p>

      <EnglishOnlyNote />

      <aside className="mt-8 rounded-md border border-amber/60 bg-panel px-4 py-3">
        <p className="font-semibold text-amber">
          <T k="learn.honest.title" />
        </p>
        <p className="mt-1 text-[15px] leading-relaxed">
          <T k="learn.honest.body" />
        </p>
      </aside>

      <div className="mt-6 flex flex-wrap gap-2">
        <Link href={`/learn/${LESSONS[0].slug}`} className={buttonClass("primary", "lg")}>
          <T k="learn.start" />
        </Link>
        <Link href="/learn/candlesticks" className={buttonClass("secondary", "lg")}>
          <T k="learn.patterns.open" />
        </Link>
      </div>
      <p className="mt-3 text-[13px] text-faint">
        <T k="learn.localNote" />
      </p>

      <ol className="relative mt-12 flex flex-col gap-10 border-l border-line pl-6 sm:pl-8">
        {LEVELS.map((level) => {
          const lessons = lessonsInLevel(level.id);
          return (
            <li key={level.id} className="relative">
              <span aria-hidden className="absolute -left-[31px] top-1.5 h-3 w-3 rounded-full border-2 border-amber bg-bg sm:-left-[39px]" />
              <p className="text-[13px] font-medium text-amber">
                <T k="learn.levelN" vars={{ n: level.id }} />
              </p>
              <h2 className="text-xl font-semibold leading-snug">{level.title}</h2>
              <p className="mt-1 text-[15px] text-muted">{level.goal}</p>
              <div className="mt-3">
                <LevelProgress slugs={lessons.map((l) => l.slug)} />
              </div>
              <ul className="mt-4 flex flex-col divide-y divide-line rounded-lg border border-line bg-panel">
                {lessons.map((l) => (
                  <li key={l.slug}>
                    <Link href={`/learn/${l.slug}`} className="flex items-center gap-3 px-3 py-3 hover:bg-raised">
                      <LessonTick slug={l.slug} />
                      <span className="flex-1 text-[15px] leading-snug">{l.title}</span>
                      <span className="num shrink-0 text-[13px] text-faint">
                        <T k="learn.minutes" vars={{ n: l.minutes }} />
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1">
                <Link href={`/learn/quiz/${level.slug}`} className="text-sm font-medium text-accent hover:underline">
                  <T k="learn.takeQuiz" />
                </Link>
                <QuizBest quizKey={`level-${level.id}`} />
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
