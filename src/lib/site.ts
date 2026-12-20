/** Facts about the site that several public pages share. */

export const SITE_NAME = "PaperTrade Academy";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://papertrade-academy.vercel.app";

/** Shown on the legal pages. The owner sets it in the Vercel environment. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";

/** Optional: the real name of the person who runs the site, shown on the About page. Never invented. */
export const OWNER_NAME = (process.env.NEXT_PUBLIC_OWNER_NAME ?? "").trim();

/**
 * Google AdSense publisher ID, like ca-pub-1234567890123456. Leave unset until Google approves the site:
 * with no value, the site loads no ad code at all. Anything that is not a valid ID is ignored.
 */
const rawAdsenseClient = (process.env.NEXT_PUBLIC_ADSENSE_CLIENT ?? "").trim();
export const ADSENSE_CLIENT = /^ca-pub-\d{10,20}$/.test(rawAdsenseClient) ? rawAdsenseClient : "";

/** Content of the Google Search Console "HTML tag" verification. Optional: DNS verification works too. */
export const GSC_VERIFICATION = (process.env.NEXT_PUBLIC_GSC_VERIFICATION ?? "").trim();

/** Bump when the legal text changes in a way users should know about. */
export const LEGAL_UPDATED = "20 December 2026";
