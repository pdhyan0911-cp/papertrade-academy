import { auth } from "./messages/auth";
import { chart } from "./messages/chart";
import { common } from "./messages/common";
import { explain } from "./messages/explain";
import { learn } from "./messages/learn";
import { options } from "./messages/options";
import { screener } from "./messages/screener";
import { site } from "./messages/site";
import { social } from "./messages/social";
import { terminal } from "./messages/terminal";

/**
 * To add a feature's text: create messages/<feature>.ts with defineMessages,
 * import it here and spread it into both languages.
 */
const en = {
  ...common.en,
  ...explain.en,
  ...auth.en,
  ...chart.en,
  ...learn.en,
  ...site.en,
  ...screener.en,
  ...options.en,
  ...social.en,
  ...terminal.en,
};

const hi: Record<keyof typeof en, string> = {
  ...common.hi,
  ...explain.hi,
  ...auth.hi,
  ...chart.hi,
  ...learn.hi,
  ...site.hi,
  ...screener.hi,
  ...options.hi,
  ...social.hi,
  ...terminal.hi,
};

export const messages = { en, hi };
export type Locale = keyof typeof messages;
export type MsgKey = keyof typeof en;
export const LOCALES: Locale[] = ["en", "hi"];

export function translate(
  locale: Locale,
  key: MsgKey,
  vars?: Record<string, string | number>,
): string {
  let text: string = messages[locale][key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [name, value] of Object.entries(vars)) {
      text = text.replaceAll(`{${name}}`, String(value));
    }
  }
  return text;
}
