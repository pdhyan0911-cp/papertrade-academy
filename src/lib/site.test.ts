import { describe, expect, it } from "vitest";
import sitemap from "@/app/sitemap";
import robots from "@/app/robots";
import { LESSONS } from "@/lib/learn/curriculum";
import { PATTERNS } from "@/lib/learn/patterns";
import { INSTRUMENTS } from "@/lib/market/instruments";
import { MARKETS, getMarket } from "@/lib/market/markets";
import { CLASS_RULES } from "@/lib/engine/rules";
import { messages } from "@/lib/i18n/messages";

describe("sitemap", () => {
  const urls = sitemap().map((e) => new URL(e.url).pathname);

  it("has no duplicates", () => {
    expect(new Set(urls).size).toBe(urls.length);
  });

  it("lists every lesson, pattern and market", () => {
    for (const l of LESSONS) expect(urls).toContain(`/learn/${l.slug}`);
    expect(urls.filter((u) => u.startsWith("/learn/candlesticks/")).length).toBeGreaterThanOrEqual(PATTERNS.length);
    for (const m of MARKETS) expect(urls).toContain(`/markets/${m.slug}`);
    for (const p of ["/", "/learn", "/markets", "/about", "/terms", "/privacy", "/risk-disclosure"]) expect(urls).toContain(p);
  });

  it("never lists private pages", () => {
    for (const u of urls) {
      expect(u.startsWith("/app")).toBe(false);
      expect(u.startsWith("/api")).toBe(false);
      expect(u).not.toMatch(/login|signup|onboarding/);
    }
  });

  it("robots blocks the terminal and the API and points at the sitemap", () => {
    const r = robots();
    const rule = Array.isArray(r.rules) ? r.rules[0] : r.rules;
    expect(rule.disallow).toEqual(expect.arrayContaining(["/app", "/api/"]));
    expect(String(r.sitemap)).toMatch(/\/sitemap\.xml$/);
  });
});

describe("markets", () => {
  it("has unique slugs and finds each by slug", () => {
    expect(new Set(MARKETS.map((m) => m.slug)).size).toBe(MARKETS.length);
    for (const m of MARKETS) expect(getMarket(m.slug)).toBe(m);
    expect(getMarket("nope")).toBeUndefined();
  });

  it("covers every tradable asset class with at least one instrument", () => {
    const tradableClasses = new Set(INSTRUMENTS.filter((i) => i.tradable).map((i) => i.class));
    expect([...tradableClasses].sort()).toEqual(MARKETS.map((m) => m.class).sort());
    for (const m of MARKETS) {
      expect(INSTRUMENTS.some((i) => i.class === m.class && i.tradable)).toBe(true);
      expect(CLASS_RULES[m.class].leverage).toBeGreaterThan(1);
      expect(m.about.length).toBeGreaterThanOrEqual(2);
    }
  });
});

describe("translations", () => {
  it("has a Hindi string for every site key, with the same placeholders", () => {
    const keys = Object.keys(messages.en).filter((k) => k.startsWith("site."));
    expect(keys.length).toBeGreaterThan(40);
    for (const k of keys) {
      const en = (messages.en as Record<string, string>)[k];
      const hi = (messages.hi as Record<string, string>)[k];
      expect(hi, k).toBeTruthy();
      const vars = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
      expect(vars(hi), k).toEqual(vars(en));
    }
  });
});
