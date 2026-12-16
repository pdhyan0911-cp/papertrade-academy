"use client";

import { useMemo, useState } from "react";
import { useT } from "@/lib/i18n";
import { trendBefore } from "@/lib/learn/candles";
import { PATTERN_BY_ID } from "@/lib/learn/patterns";
import { makeQuestions } from "@/lib/learn/practice";
import { CandleIllustration } from "./candle-illustration";
import { QuizRunner, type QuizItem } from "./quiz-runner";

const COUNT = 10;

/** "Which pattern is this?" Fixed seed on first load so server and browser agree; new sets use a fresh seed. */
export function PatternPractice() {
  const t = useT();
  const [seed, setSeed] = useState(1);
  const items = useMemo<QuizItem[]>(
    () =>
      makeQuestions(seed, COUNT).map((q) => {
        const def = PATTERN_BY_ID[q.answer];
        const from = def.exampleAt - (def.span - 1);
        const found = trendBefore(def.example, from);
        const trend = found === "up" ? t("learn.context.up") : found === "down" ? t("learn.context.down") : t("learn.context.none");
        return {
          id: q.answer,
          prompt: t("learn.practice.ask"),
          detail: t("learn.practice.trend", { trend }),
          visual: <CandleIllustration candles={def.example} highlight={[from, def.exampleAt]} label="Candlestick chart with highlighted candles" />,
          options: q.options.map((id) => PATTERN_BY_ID[id].name),
          answer: q.options.indexOf(q.answer),
          why: `${def.name}: ${def.summary}`,
        };
      }),
    [seed, t],
  );
  return <QuizRunner key={seed} items={items} quizKey="patterns" backHref="/learn/candlesticks" onNewSet={() => setSeed(Math.floor(Math.random() * 1_000_000) + 2)} />;
}
