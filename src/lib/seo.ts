import type { Metadata } from "next";

const SITE = "PaperTrade Academy";

/**
 * Per-page metadata with matching Open Graph tags. Next.js does not merge the
 * root openGraph into a page's, so every public page sets its own.
 */
export function pageMeta(opts: { title: string; description: string; path: string; index?: boolean }): Metadata {
  return {
    title: opts.title,
    description: opts.description,
    alternates: { canonical: opts.path },
    robots: opts.index === false ? { index: false, follow: true } : undefined,
    openGraph: {
      type: "article",
      siteName: SITE,
      url: opts.path,
      title: `${opts.title} | ${SITE}`,
      description: opts.description,
    },
    twitter: { card: "summary", title: `${opts.title} | ${SITE}`, description: opts.description },
  };
}
