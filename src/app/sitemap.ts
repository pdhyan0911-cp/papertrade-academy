import type { MetadataRoute } from "next";
import { LEVELS, LESSONS } from "@/lib/learn/curriculum";
import { PATTERNS, patternSlug } from "@/lib/learn/patterns";
import { MARKETS } from "@/lib/market/markets";
import { SITE_URL } from "@/lib/site";

/**
 * Public, indexable pages only. The terminal, login and API are left out on purpose.
 * Dates are omitted: a made-up "last modified" is worse than none.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const url = (path: string, priority: number): MetadataRoute.Sitemap[number] => ({ url: `${SITE_URL}${path}`, priority });
  return [
    url("/", 1),
    url("/learn", 0.9),
    ...LESSONS.map((l) => url(`/learn/${l.slug}`, 0.7)),
    url("/learn/candlesticks", 0.8),
    ...PATTERNS.map((p) => url(`/learn/candlesticks/${patternSlug(p.id)}`, 0.6)),
    url("/learn/candlesticks/practice", 0.5),
    ...LEVELS.map((l) => url(`/learn/quiz/${l.slug}`, 0.4)),
    url("/markets", 0.8),
    ...MARKETS.map((m) => url(`/markets/${m.slug}`, 0.7)),
    url("/calendar", 0.6),
    url("/about", 0.4),
    url("/risk-disclosure", 0.4),
    url("/terms", 0.2),
    url("/privacy", 0.2),
  ];
}
