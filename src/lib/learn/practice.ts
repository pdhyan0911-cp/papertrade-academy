import { detectAt } from "./candles";
import { PATTERNS, type PatternDef } from "./patterns";
import type { PatternId } from "./candles";

export interface PracticeQuestion {
  answer: PatternId;
  /** Option ids in display order; always includes the answer exactly once. */
  options: PatternId[];
}

/** Small seeded generator so the server and the browser build the same first set. */
function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], rnd: () => number): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Ids the detector also finds in this pattern's own example. These can never be offered as wrong answers. */
function alsoMatching(def: PatternDef): Set<PatternId> {
  return new Set(detectAt(def.example, def.exampleAt).map((h) => h.id));
}

/**
 * Builds a set of questions: each pattern at most once, three wrong options that are
 * not also valid readings of the same drawing, mostly from the same candle family.
 */
export function makeQuestions(seed: number, count = 10): PracticeQuestion[] {
  const rnd = rng(seed);
  const picked = shuffle(PATTERNS, rnd).slice(0, Math.min(count, PATTERNS.length));
  return picked.map((def) => {
    const banned = alsoMatching(def);
    const pool = PATTERNS.filter((p) => !banned.has(p.id) && p.id !== def.id);
    const same = shuffle(pool.filter((p) => p.span === def.span), rnd);
    const other = shuffle(pool.filter((p) => p.span !== def.span), rnd);
    const wrong = [...same, ...other].slice(0, 3).map((p) => p.id);
    return { answer: def.id, options: shuffle([def.id, ...wrong], rnd) };
  });
}
