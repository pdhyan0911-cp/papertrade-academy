"use client";

import { useSyncExternalStore } from "react";
import { cn } from "@/lib/cn";
import { useT } from "@/lib/i18n";
import { countDone, setDone } from "@/lib/learn/progress";
import { getProgress, getServerProgress, subscribeProgress, updateProgress } from "@/lib/learn/progress-store";

export const useProgress = () => useSyncExternalStore(subscribeProgress, getProgress, getServerProgress);

export function LevelProgress({ slugs }: { slugs: string[] }) {
  const t = useT();
  const done = countDone(useProgress(), slugs);
  const pct = slugs.length ? Math.round((done / slugs.length) * 100) : 0;
  return (
    <div className="flex items-center gap-3 text-[13px] text-muted">
      <div className="h-1.5 w-24 overflow-hidden rounded-full bg-raised" role="progressbar" aria-valuemin={0} aria-valuemax={slugs.length} aria-valuenow={done} aria-label={t("learn.progress", { done, total: slugs.length })}>
        <div className="h-full bg-up" style={{ width: `${pct}%` }} />
      </div>
      <span className="num">{t("learn.progress", { done, total: slugs.length })}</span>
    </div>
  );
}

/** A tick next to a lesson in a list. Shows a hollow ring until the lesson is done. */
export function LessonTick({ slug }: { slug: string }) {
  const t = useT();
  const done = useProgress().done.includes(slug);
  return (
    <span
      role="img"
      aria-label={done ? t("learn.done") : ""}
      aria-hidden={!done}
      className={cn("grid h-5 w-5 shrink-0 place-items-center rounded-full border text-[11px] leading-none", done ? "border-up bg-up text-[#031a10]" : "border-line text-transparent")}
    >
      ✓
    </span>
  );
}

export function DoneButton({ slug }: { slug: string }) {
  const t = useT();
  const done = useProgress().done.includes(slug);
  return (
    <button
      type="button"
      aria-pressed={done}
      onClick={() => updateProgress((p) => setDone(p, slug, !done))}
      className={cn(
        "inline-flex h-10 items-center gap-2 rounded-md border px-4 text-sm font-medium transition-colors",
        done ? "border-up/60 bg-up-bg text-ink" : "border-line text-ink hover:bg-raised",
      )}
    >
      <span aria-hidden>{done ? "✓" : "○"}</span>
      {done ? t("learn.done") : t("learn.markDone")}
    </button>
  );
}

export function QuizBest({ quizKey }: { quizKey: string }) {
  const t = useT();
  const best = useProgress().quiz[quizKey];
  if (!best) return null;
  return <span className="num text-[13px] text-muted">{t("learn.quizBest", { score: best.score, total: best.total })}</span>;
}
