"use client";

import { useLocale } from "@/lib/i18n";

export function LocaleToggle() {
  const { locale, setLocale, t } = useLocale();
  return (
    <button
      type="button"
      onClick={() => setLocale(locale === "en" ? "hi" : "en")}
      aria-label={t("locale.toggle")}
      title={t("locale.toggle")}
      className="grid h-9 min-w-9 place-items-center rounded-md border border-line px-2 text-[13px] font-medium text-muted transition-colors hover:text-ink"
    >
      {t("locale.next")}
    </button>
  );
}
