/** Facts about the site that several public pages share. */

export const SITE_NAME = "PaperTrade Academy";
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "https://papertrade-academy.vercel.app";

/** Shown on the legal pages. The owner sets it in the Vercel environment. */
export const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";

/** Bump when the legal text changes in a way users should know about. */
export const LEGAL_UPDATED = "15 December 2026";
