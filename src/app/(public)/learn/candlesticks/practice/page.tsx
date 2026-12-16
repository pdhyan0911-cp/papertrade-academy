import type { Metadata } from "next";
import { BackLink } from "@/components/learn/lesson-body";
import { PatternPractice } from "@/components/learn/pattern-practice";
import { T } from "@/components/t";
import { pageMeta } from "@/lib/seo";

export const metadata: Metadata = pageMeta({
  title: "Candlestick pattern practice quiz",
  description: "Ten drawn charts. Name the highlighted candlestick pattern.",
  path: "/learn/candlesticks/practice",
});

export default function PracticePage() {
  return (
    <div className="mx-auto max-w-2xl px-4 pt-8 sm:px-5 sm:pt-12">
      <BackLink href="/learn/candlesticks">
        <T k="learn.patterns.title" />
      </BackLink>
      <h1 className="mt-6 text-3xl font-semibold tracking-tight">
        <T k="learn.practice.title" />
      </h1>
      <p className="mb-6 mt-3 text-[16px] text-muted">
        <T k="learn.practice.lead" />
      </p>
      <PatternPractice />
    </div>
  );
}
