import { describe, expect, it } from "vitest";
import { detectAt } from "./candles";
import { PATTERN_BY_ID } from "./patterns";
import { makeQuestions } from "./practice";
import { EMPTY_PROGRESS, countDone, parseProgress, recordQuiz, setDone } from "./progress";

describe("practice questions", () => {
  it("is deterministic for a seed and differs between seeds", () => {
    expect(makeQuestions(1)).toEqual(makeQuestions(1));
    expect(makeQuestions(1)).not.toEqual(makeQuestions(2));
  });

  it("has the answer once, four distinct options and no repeated pattern in a set", () => {
    for (const seed of [1, 2, 3, 99, 12345]) {
      const qs = makeQuestions(seed, 10);
      expect(qs.length).toBe(10);
      expect(new Set(qs.map((q) => q.answer)).size).toBe(10);
      for (const q of qs) {
        expect(q.options.length).toBe(4);
        expect(new Set(q.options).size).toBe(4);
        expect(q.options.filter((o) => o === q.answer).length).toBe(1);
      }
    }
  });

  it("never offers a wrong option that the detector also finds in the same drawing", () => {
    for (let seed = 1; seed <= 40; seed++) {
      for (const q of makeQuestions(seed, 24)) {
        const def = PATTERN_BY_ID[q.answer];
        const found = new Set(detectAt(def.example, def.exampleAt).map((h) => h.id));
        for (const o of q.options) if (o !== q.answer) expect(found.has(o), `${q.answer} offered ${o}`).toBe(false);
      }
    }
  });

  it("covers all 24 patterns when asked for 24", () => {
    expect(new Set(makeQuestions(7, 24).map((q) => q.answer)).size).toBe(24);
  });
});

describe("progress", () => {
  it("marks lessons done and undone without mutating", () => {
    const a = setDone(EMPTY_PROGRESS, "trends", true);
    expect(a.done).toEqual(["trends"]);
    expect(EMPTY_PROGRESS.done).toEqual([]);
    expect(setDone(a, "trends", true)).toBe(a);
    expect(setDone(a, "trends", false).done).toEqual([]);
    expect(countDone(a, ["trends", "costs"])).toBe(1);
  });

  it("keeps only the best quiz score", () => {
    let p = recordQuiz(EMPTY_PROGRESS, "level-1", 3, 5);
    p = recordQuiz(p, "level-1", 2, 5);
    expect(p.quiz["level-1"]).toEqual({ score: 3, total: 5 });
    p = recordQuiz(p, "level-1", 5, 5);
    expect(p.quiz["level-1"]).toEqual({ score: 5, total: 5 });
    expect(recordQuiz(p, "level-1", 9, 5)).toBe(p);
    expect(recordQuiz(p, "x", 1, 0)).toBe(p);
  });

  it("survives corrupt or hostile stored data", () => {
    expect(parseProgress(null)).toEqual(EMPTY_PROGRESS);
    expect(parseProgress("nope")).toEqual(EMPTY_PROGRESS);
    expect(parseProgress({ done: "x", quiz: 5 })).toEqual(EMPTY_PROGRESS);
    const p = parseProgress({ done: ["a", "a", 7, null, "b"], quiz: { ok: { score: 2, total: 5 }, bad: { score: 9, total: 5 }, neg: { score: -1, total: 5 }, str: { score: "2", total: 5 } } });
    expect(p.done).toEqual(["a", "b"]);
    expect(Object.keys(p.quiz)).toEqual(["ok"]);
  });
});
