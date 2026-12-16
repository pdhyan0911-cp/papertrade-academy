import type { PatternId } from "./candles";

export type LevelId = 0 | 1 | 2 | 3 | 4 | 5;

export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "ul"; items: string[] }
  | { t: "note"; tone: "warn" | "info"; title: string; text: string }
  | { t: "patterns"; ids: PatternId[] }
  | { t: "anatomy" };

export interface Lesson {
  slug: string;
  level: LevelId;
  title: string;
  minutes: number;
  summary: string;
  blocks: Block[];
}

export interface Level {
  id: LevelId;
  slug: string;
  title: string;
  goal: string;
}

export interface QuizQuestion {
  q: string;
  options: string[];
  /** Index into options. */
  answer: number;
  why: string;
}

export const p = (text: string): Block => ({ t: "p", text });
export const h = (text: string): Block => ({ t: "h", text });
export const ul = (...items: string[]): Block => ({ t: "ul", items });
export const note = (tone: "warn" | "info", title: string, text: string): Block => ({ t: "note", tone, title, text });
export const patterns = (...ids: PatternId[]): Block => ({ t: "patterns", ids });
