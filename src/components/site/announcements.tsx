"use client";

import { useEffect, useState } from "react";
import { useT } from "@/lib/i18n";
import type { AnnouncementsResult } from "@/lib/announcements";

const dateFmt = new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export function Announcements() {
  const t = useT();
  const [data, setData] = useState<AnnouncementsResult | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    fetch("/api/announcements")
      .then((r) => (r.ok ? (r.json() as Promise<AnnouncementsResult>) : Promise.reject(new Error(String(r.status)))))
      .then((d) => alive && setData(d))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, []);

  const down = data?.sources.filter((s) => s.status !== "ok") ?? [];
  const names = (data?.sources ?? []).reduce<Record<string, string>>((acc, s) => ({ ...acc, [s.id]: s.name }), {});

  return (
    <section aria-labelledby="ann-heading" data-testid="announcements">
      <h2 id="ann-heading" className="text-xl font-semibold">
        {t("cal.ann.title")}
      </h2>
      <p className="mt-1 text-[15px] text-muted">{t("cal.ann.lead")}</p>

      {!data && !failed && <p className="mt-4 text-sm text-muted">{t("cal.ann.loading")}</p>}
      {failed && <p className="mt-4 text-sm text-amber">{t("cal.ann.none")}</p>}

      {data && data.items.length > 0 && (
        <ul className="mt-4 divide-y divide-line rounded-lg border border-line bg-panel">
          {data.items.map((a) => (
            <li key={a.url} className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:gap-4">
              <span className="num shrink-0 text-[13px] text-faint sm:w-28">{dateFmt.format(new Date(a.publishedAt))}</span>
              <a href={a.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 text-[15px] leading-snug hover:text-accent hover:underline">
                {a.title}
              </a>
              <span className="shrink-0 text-[12px] text-muted">{names[a.source]}</span>
            </li>
          ))}
        </ul>
      )}

      {data && down.length > 0 && (
        <div className="mt-3 text-sm text-amber" data-testid="announcements-down">
          <p>{t("cal.ann.unavailable", { names: down.map((s) => s.name).join(", ") })}</p>
          <p className="mt-1 flex flex-wrap gap-x-4 text-accent">
            {down.map((s) => (
              <a key={s.id} href={s.siteUrl} target="_blank" rel="noopener noreferrer" className="hover:underline">
                {t("cal.ann.open", { name: s.name })}
              </a>
            ))}
          </p>
        </div>
      )}
      {data && data.items.length === 0 && down.length === 0 && <p className="mt-4 text-sm text-muted">{t("cal.ann.none")}</p>}
    </section>
  );
}
