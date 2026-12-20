import type { Metadata } from "next";
import { SITE_NAME, SITE_URL } from "@/lib/site";

const SITE = SITE_NAME;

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
      images: [{ url: "/opengraph-image", width: 1200, height: 630, alt: `${SITE}: practice trading with virtual money` }],
    },
    twitter: { card: "summary_large_image", title: `${opts.title} | ${SITE}`, description: opts.description, images: ["/twitter-image"] },
  };
}

const ORGANISATION = { "@type": "Organization", name: SITE_NAME, url: SITE_URL };

/** schema.org BreadcrumbList. `path` is the site path, for example "/learn/trends". */
export function breadcrumbLd(items: { name: string; path: string }[]) {
  return {
    "@type": "BreadcrumbList",
    itemListElement: items.map((it, i) => ({ "@type": "ListItem", position: i + 1, name: it.name, item: `${SITE_URL}${it.path}` })),
  };
}

/**
 * schema.org Article for a lesson or guide. No author person and no dates are claimed: the publisher is the site,
 * and a made-up date or byline would be worse than none.
 */
export function articleLd(opts: { title: string; description: string; path: string; section?: string; words?: number }) {
  return {
    "@type": "Article",
    headline: opts.title,
    description: opts.description,
    url: `${SITE_URL}${opts.path}`,
    mainEntityOfPage: `${SITE_URL}${opts.path}`,
    inLanguage: "en",
    isAccessibleForFree: true,
    ...(opts.section ? { articleSection: opts.section } : {}),
    ...(opts.words ? { wordCount: opts.words } : {}),
    publisher: ORGANISATION,
  };
}

/** schema.org Course for the course overview page. */
export function courseLd(opts: { name: string; description: string; path: string }) {
  return {
    "@type": "Course",
    name: opts.name,
    description: opts.description,
    url: `${SITE_URL}${opts.path}`,
    provider: ORGANISATION,
    inLanguage: "en",
    isAccessibleForFree: true,
    educationalLevel: "Beginner",
  };
}

/** Wraps several schema.org nodes in one @graph. */
export function graph(...nodes: Record<string, unknown>[]) {
  return { "@context": "https://schema.org", "@graph": nodes };
}
