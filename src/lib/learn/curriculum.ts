import { FOUNDATION_LESSONS } from "./lessons-foundation";
import { SKILL_LESSONS } from "./lessons-skills";
import type { Level, LevelId, Lesson } from "./types";

export type { Block, Level, LevelId, Lesson, QuizQuestion } from "./types";
export { QUIZZES } from "./quizzes";

export const LEVELS: Level[] = [
  { id: 0, slug: "start", title: "Before you start", goal: "Understand what trading is, what the odds are, and what costs do." },
  { id: 1, slug: "charts", title: "Reading a chart", goal: "Read price, volume, candles, trends and levels. Use the basic order types." },
  { id: 2, slug: "candlesticks", title: "Candlestick patterns", goal: "Know 24 patterns, what each says about buyers and sellers, and how reliable they really are." },
  { id: 3, slug: "tools", title: "Indicators and tools", goal: "Use moving averages, RSI, MACD, Bollinger Bands and volume without fooling yourself." },
  { id: 4, slug: "risk", title: "Risk and your plan", goal: "Size positions, place stops, measure expectancy, survive drawdowns, keep a journal." },
  { id: 5, slug: "advanced", title: "Advanced topics", goal: "Options basics, market structure, backtesting, psychology, and real-money readiness." },
];

export const LESSONS: Lesson[] = [...FOUNDATION_LESSONS, ...SKILL_LESSONS];

/** Route segments under /learn that are not lesson slugs. */
export const RESERVED_SLUGS = ["candlesticks", "quiz"] as const;

export const lessonBySlug = (slug: string) => LESSONS.find((l) => l.slug === slug);
export const levelById = (id: LevelId) => LEVELS[id];
export const levelBySlug = (slug: string) => LEVELS.find((l) => l.slug === slug);
export const lessonsInLevel = (id: LevelId) => LESSONS.filter((l) => l.level === id);

/** Previous and next lesson in reading order, across levels. */
export function neighbours(slug: string): { prev?: Lesson; next?: Lesson } {
  const i = LESSONS.findIndex((l) => l.slug === slug);
  return { prev: i > 0 ? LESSONS[i - 1] : undefined, next: i >= 0 ? LESSONS[i + 1] : undefined };
}

/** Words of readable text in a lesson: summary plus every paragraph, heading, list item and callout. */
export function lessonWordCount(l: Lesson): number {
  const texts: string[] = [l.summary];
  for (const b of l.blocks) {
    if (b.t === "p" || b.t === "h") texts.push(b.text);
    else if (b.t === "ul") texts.push(...b.items);
    else if (b.t === "note") texts.push(b.title, b.text);
  }
  return texts.join(" ").split(/\s+/).filter(Boolean).length;
}

export const totalMinutes = () => LESSONS.reduce((sum, l) => sum + l.minutes, 0);
