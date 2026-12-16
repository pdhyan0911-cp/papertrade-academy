/** Learning progress: lessons marked done and best quiz scores. Pure functions plus a tiny storage layer. */

export interface QuizBest {
  score: number;
  total: number;
}
export interface Progress {
  v: 1;
  done: string[];
  quiz: Record<string, QuizBest>;
}

export const EMPTY_PROGRESS: Progress = { v: 1, done: [], quiz: {} };
export const PROGRESS_KEY = "pt_learn_v1";

const isCount = (n: unknown): n is number => typeof n === "number" && Number.isInteger(n) && n >= 0 && n <= 1000;

/** Accepts anything (including corrupt or hand-edited storage) and returns a safe Progress. */
export function parseProgress(raw: unknown): Progress {
  if (typeof raw !== "object" || raw === null) return EMPTY_PROGRESS;
  const r = raw as Record<string, unknown>;
  const done = Array.isArray(r.done) ? [...new Set(r.done.filter((x): x is string => typeof x === "string" && x.length < 80))].slice(0, 200) : [];
  const quiz: Record<string, QuizBest> = {};
  if (typeof r.quiz === "object" && r.quiz !== null) {
    for (const [key, val] of Object.entries(r.quiz as Record<string, unknown>).slice(0, 50)) {
      if (typeof val !== "object" || val === null) continue;
      const { score, total } = val as Record<string, unknown>;
      if (isCount(score) && isCount(total) && total > 0 && score <= total) quiz[key] = { score, total };
    }
  }
  return { v: 1, done, quiz };
}

export function setDone(p: Progress, slug: string, on: boolean): Progress {
  const has = p.done.includes(slug);
  if (on === has) return p;
  return { ...p, done: on ? [...p.done, slug] : p.done.filter((s) => s !== slug) };
}

/** Keeps the best result, comparing by share of correct answers. */
export function recordQuiz(p: Progress, key: string, score: number, total: number): Progress {
  if (!isCount(score) || !isCount(total) || total === 0 || score > total) return p;
  const old = p.quiz[key];
  if (old && old.score / old.total >= score / total) return p;
  return { ...p, quiz: { ...p.quiz, [key]: { score, total } } };
}

export const countDone = (p: Progress, slugs: string[]) => slugs.filter((s) => p.done.includes(s)).length;

export function loadProgress(): Progress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? parseProgress(JSON.parse(raw)) : EMPTY_PROGRESS;
  } catch {
    return EMPTY_PROGRESS;
  }
}

export function saveProgress(p: Progress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(p));
  } catch {
    /* storage can be blocked or full; progress then lasts for this page view only */
  }
}
