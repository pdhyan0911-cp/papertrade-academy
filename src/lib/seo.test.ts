import { afterEach, describe, expect, it, vi } from "vitest";
import { articleLd, breadcrumbLd, courseLd, graph } from "./seo";
import { LESSONS, lessonWordCount } from "./learn/curriculum";

describe("structured data", () => {
  it("builds absolute breadcrumb URLs in order", () => {
    const b = breadcrumbLd([
      { name: "Course", path: "/learn" },
      { name: "Trends", path: "/learn/trends" },
    ]);
    expect(b.itemListElement.map((i) => i.position)).toEqual([1, 2]);
    expect(b.itemListElement[1].item).toMatch(/^https?:\/\/.+\/learn\/trends$/);
  });

  it("claims no author and no dates", () => {
    const a = articleLd({ title: "T", description: "D", path: "/learn/x" });
    expect(a).not.toHaveProperty("author");
    expect(a).not.toHaveProperty("datePublished");
    expect(a).not.toHaveProperty("dateModified");
    expect(a.publisher.name).toBe("PaperTrade Academy");
  });

  it("wraps nodes in one graph", () => {
    const g = graph(courseLd({ name: "N", description: "D", path: "/learn" }));
    expect(g["@context"]).toBe("https://schema.org");
    expect(g["@graph"]).toHaveLength(1);
  });

  it("counts lesson words", () => {
    for (const l of LESSONS) expect(lessonWordCount(l)).toBeGreaterThan(50);
  });
});

describe("ad switch", () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it("is off when unset", async () => {
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "");
    vi.resetModules();
    const { ADSENSE_CLIENT } = await import("./site");
    expect(ADSENSE_CLIENT).toBe("");
  });

  it("accepts a valid publisher id", async () => {
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", " ca-pub-1234567890123456 ");
    vi.resetModules();
    const { ADSENSE_CLIENT } = await import("./site");
    expect(ADSENSE_CLIENT).toBe("ca-pub-1234567890123456");
  });

  it("ignores anything that is not a publisher id", async () => {
    for (const bad of ["pub-1234567890123456", "ca-pub-12", "ca-pub-1234567890123456\"><script>", "<script>alert(1)</script>"]) {
      vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", bad);
      vi.resetModules();
      const { ADSENSE_CLIENT } = await import("./site");
      expect(ADSENSE_CLIENT).toBe("");
    }
  });

  it("writes the ads.txt line only with a valid id", async () => {
    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "ca-pub-1234567890123456");
    vi.resetModules();
    const on = await import("../app/ads.txt/route");
    const res = on.GET();
    expect(res.status).toBe(200);
    expect(await res.text()).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");

    vi.stubEnv("NEXT_PUBLIC_ADSENSE_CLIENT", "");
    vi.resetModules();
    const off = await import("../app/ads.txt/route");
    expect(off.GET().status).toBe(404);
  });
});
