import { describe, expect, it } from "vitest";
import { ALL_PATTERN_IDS } from "./candles";
import { LESSONS, LEVELS, QUIZZES, RESERVED_SLUGS, lessonBySlug, lessonsInLevel, neighbours } from "./curriculum";

const wordCount = (s: string) => s.split(/\s+/).filter(Boolean).length;

describe("curriculum", () => {
  it("has six levels with ids matching their position", () => {
    expect(LEVELS.map((l) => l.id)).toEqual([0, 1, 2, 3, 4, 5]);
    expect(new Set(LEVELS.map((l) => l.slug)).size).toBe(6);
  });

  it("has unique, url-safe lesson slugs that do not clash with fixed routes", () => {
    const slugs = LESSONS.map((l) => l.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const s of slugs) {
      expect(s).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
      expect(RESERVED_SLUGS as readonly string[]).not.toContain(s);
    }
  });

  it("gives every level at least four lessons", () => {
    for (const level of LEVELS) expect(lessonsInLevel(level.id).length, level.title).toBeGreaterThanOrEqual(4);
  });

  it("keeps lessons a readable length and complete", () => {
    for (const l of LESSONS) {
      const text = l.blocks.flatMap((b) => ("text" in b ? [b.text] : "items" in b ? b.items : [])).join(" ");
      expect(wordCount(text), l.slug).toBeGreaterThan(70);
      expect(wordCount(text), l.slug).toBeLessThan(450);
      expect(l.title.length).toBeGreaterThan(5);
      expect(l.summary.length).toBeGreaterThan(20);
      expect(l.minutes).toBeGreaterThan(0);
    }
  });

  it("never promises profit or tells readers to buy something specific", () => {
    const all = JSON.stringify(LESSONS).toLowerCase();
    for (const bad of ["guaranteed profit", "you will make money", "risk-free", "sure shot", "buy reliance", "buy bitcoin"]) {
      expect(all.includes(bad), bad).toBe(false);
    }
  });

  it("embeds only real pattern ids, and every pattern is taught somewhere", () => {
    const used = new Set<string>();
    for (const l of LESSONS) for (const b of l.blocks) if (b.t === "patterns") for (const id of b.ids) used.add(id);
    for (const id of used) expect(ALL_PATTERN_IDS as readonly string[]).toContain(id);
    for (const id of ALL_PATTERN_IDS) expect(used.has(id), `${id} is not in any lesson`).toBe(true);
  });

  it("links lessons in reading order", () => {
    expect(neighbours(LESSONS[0].slug).prev).toBeUndefined();
    expect(neighbours(LESSONS[0].slug).next?.slug).toBe(LESSONS[1].slug);
    expect(neighbours(LESSONS[LESSONS.length - 1].slug).next).toBeUndefined();
    expect(lessonBySlug("nope")).toBeUndefined();
  });
});

describe("quizzes", () => {
  it("has five valid questions per level", () => {
    for (const level of LEVELS) {
      const qs = QUIZZES[level.id];
      expect(qs.length, level.title).toBe(5);
      for (const q of qs) {
        expect(q.options.length).toBeGreaterThanOrEqual(3);
        expect(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.options.length).toBe(true);
        expect(new Set(q.options).size, q.q).toBe(q.options.length);
        expect(q.why.length).toBeGreaterThan(20);
      }
    }
  });

  it("does not always put the right answer in the same place", () => {
    const positions = LEVELS.flatMap((l) => QUIZZES[l.id].map((q) => q.answer));
    expect(new Set(positions).size).toBeGreaterThanOrEqual(3);
  });
});
