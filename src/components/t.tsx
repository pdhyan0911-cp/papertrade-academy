"use client";

import { useLocale, useT, type MsgKey } from "@/lib/i18n";

/** Translated text for use inside server components. */
export function T({ k, vars }: { k: MsgKey; vars?: Record<string, string | number> }) {
  const t = useT();
  return <>{t(k, vars)}</>;
}

/** Shown only when the interface is in Hindi: the lesson text itself is English. */
export function EnglishOnlyNote() {
  const { locale, t } = useLocale();
  if (locale === "en") return null;
  return <p className="mt-4 text-[13px] text-muted">{t("learn.englishOnly")}</p>;
}
