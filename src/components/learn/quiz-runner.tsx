"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";
import { buttonClass } from "@/components/ui";
import { useT } from "@/lib/i18n";
import { recordQuiz } from "@/lib/learn/progress";
import { updateProgress } from "@/lib/learn/progress-store";

export interface QuizItem {
  id: string;
  prompt: string;
  visual?: ReactNode;
  options: string[];
  answer: number;
  why: string;
  /** Extra line under the prompt, for example the trend before a pattern. */
  detail?: string;
}

interface Props {
  items: QuizItem[];
  /** Where the best score is saved. */
  quizKey: string;
  backHref: string;
  onNewSet?: () => void;
}

export function QuizRunner({ items, quizKey, backHref, onNewSet }: Props) {
  const t = useT();
  const [index, setIndex] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const item = items[index];

  function check() {
    if (picked === null || checked) return;
    setChecked(true);
    if (picked === item.answer) setScore((s) => s + 1);
  }

  function next() {
    if (index + 1 < items.length) {
      setIndex(index + 1);
      setPicked(null);
      setChecked(false);
      return;
    }
    updateProgress((p) => recordQuiz(p, quizKey, score, items.length));
    setFinished(true);
  }

  function restart() {
    setIndex(0);
    setPicked(null);
    setChecked(false);
    setScore(0);
    setFinished(false);
  }

  if (finished) {
    return (
      <div className="flex flex-col items-start gap-4 rounded-lg border border-line bg-panel p-5" role="status">
        <p className="text-xl font-semibold num">{t("learn.quiz.score", { score, total: items.length })}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={buttonClass("primary")} onClick={onNewSet ?? restart}>
            {onNewSet ? t("learn.quiz.newSet") : t("learn.quiz.retry")}
          </button>
          <Link href={backHref} className={buttonClass("secondary")}>
            {t("learn.quiz.back")}
          </Link>
        </div>
      </div>
    );
  }

  const right = checked && picked === item.answer;

  return (
    <section className="flex flex-col gap-4 rounded-lg border border-line bg-panel p-4 sm:p-5" aria-labelledby="quiz-q">
      <p className="num text-[13px] text-muted">{t("learn.quiz.question", { n: index + 1, total: items.length })}</p>
      {item.visual && <div className="rounded-md border border-line bg-bg p-2">{item.visual}</div>}
      <h2 id="quiz-q" className="text-base font-semibold leading-snug">
        {item.prompt}
      </h2>
      {item.detail && <p className="-mt-2 text-[13px] text-muted">{item.detail}</p>}
      <div role="radiogroup" aria-labelledby="quiz-q" className="flex flex-col gap-2">
        {item.options.map((opt, i) => {
          const isPicked = picked === i;
          const isAnswer = checked && i === item.answer;
          const isWrong = checked && isPicked && i !== item.answer;
          return (
            <button
              key={opt}
              type="button"
              role="radio"
              aria-checked={isPicked}
              disabled={checked}
              onClick={() => setPicked(i)}
              className={cn(
                "flex min-h-11 items-start gap-3 rounded-md border px-3 py-2.5 text-left text-sm transition-colors",
                !checked && (isPicked ? "border-accent bg-raised" : "border-line hover:bg-raised"),
                isAnswer && "border-up bg-up-bg",
                isWrong && "border-down bg-down-bg",
                checked && !isAnswer && !isWrong && "border-line opacity-70",
              )}
            >
              <span aria-hidden className="mt-0.5 w-4 shrink-0 text-center text-xs">
                {isAnswer ? "✓" : isWrong ? "✗" : isPicked ? "●" : "○"}
              </span>
              <span>{opt}</span>
            </button>
          );
        })}
      </div>
      {checked && (
        <p className={cn("rounded-md border px-3 py-2 text-sm", right ? "border-up/50 bg-up-bg" : "border-down/50 bg-down-bg")} role="status">
          <strong>{right ? t("learn.quiz.correct") : t("learn.quiz.wrong")}</strong> {item.why}
        </p>
      )}
      <div>
        {!checked ? (
          <button type="button" className={buttonClass("primary")} disabled={picked === null} onClick={check}>
            {t("learn.quiz.check")}
          </button>
        ) : (
          <button type="button" className={buttonClass("primary")} onClick={next} autoFocus>
            {index + 1 < items.length ? t("learn.quiz.next") : t("learn.quiz.finish")}
          </button>
        )}
      </div>
    </section>
  );
}
