"use client";

import Link from "next/link";
import { useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { apiSend } from "@/components/terminal/api-client";
import { cn } from "@/lib/cn";
import { formatPct } from "@/lib/format";
import { useLocale } from "@/lib/i18n";
import type { TraderProfile } from "@/lib/engine/social";

export function TraderProfileView({ profile }: { profile: TraderProfile | null }) {
  const { t, locale } = useLocale();
  const [following, setFollowing] = useState(profile?.following ?? false);
  const [followers, setFollowers] = useState(profile?.followers ?? 0);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    if (!profile) return;
    const next = !following;
    const res = await apiSend<{ ok: boolean }>("POST", "/api/follow", { userId: profile.userId, follow: next });
    if (!res.ok) return setError(res.error);
    setError(null);
    setFollowing(next);
    setFollowers((n) => Math.max(0, n + (next ? 1 : -1)));
  }

  const joined = profile ? new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(profile.joinedAt)) : "";
  const stat = "rounded-md border border-line bg-panel px-3 py-2";

  return (
    <div className="mx-auto flex min-h-dvh max-w-2xl flex-col px-3 pb-12 sm:px-5">
      <header className="flex items-center gap-3 py-3">
        <Link href="/app/leaderboard" className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:text-ink">
          ← {t("lb.title")}
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>

      {!profile ? (
        <p className="mt-6 text-sm text-muted" data-testid="trader-hidden">
          {t("lb.profile.hidden")}
        </p>
      ) : (
        <>
          <h1 className="text-2xl font-semibold tracking-tight" data-testid="trader-name">
            {profile.name}
          </h1>
          <p className="mt-1 text-[13px] text-muted">
            {t("lb.profile.since", { date: joined })} · {t("lb.profile.followers", { n: followers })} · {profile.currency}
          </p>
          {profile.isYou && !profile.onBoard && <p className="mt-3 rounded-md border border-amber/60 bg-panel px-3 py-2 text-[13px]">{t("lb.profile.private")}</p>}
          {!profile.isYou && (
            <div className="mt-3">
              <button type="button" onClick={() => void toggle()} aria-pressed={following} className={cn("h-10 rounded-md border px-4 text-sm", following ? "border-accent bg-raised font-medium" : "border-line hover:bg-raised")} data-testid="trader-follow">
                {following ? t("lb.following") : t("lb.follow")}
              </button>
              {error && <p role="alert" className="mt-2 text-[13px] text-down">{error}</p>}
            </div>
          )}

          <dl className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3" data-testid="trader-stats">
            <div className={stat}>
              <dt className="text-[11px] text-muted">{t("lb.profile.return")}</dt>
              <dd className={cn("num mt-0.5 text-[17px] font-semibold", profile.returnPct > 0 ? "text-up" : profile.returnPct < 0 ? "text-down" : "")}>{formatPct(profile.returnPct, { sign: true })}</dd>
            </div>
            <div className={stat}>
              <dt className="text-[11px] text-muted">{t("lb.profile.rank")}</dt>
              <dd className="num mt-0.5 text-[17px] font-semibold">{profile.rank ?? "–"}</dd>
            </div>
            <div className={stat}>
              <dt className="text-[11px] text-muted">{t("lb.profile.trades")}</dt>
              <dd className="num mt-0.5 text-[17px] font-semibold">{profile.trades}</dd>
            </div>
            <div className={stat}>
              <dt className="text-[11px] text-muted">{t("lb.profile.closed")}</dt>
              <dd className="num mt-0.5 text-[17px] font-semibold">{profile.closedTrades}</dd>
            </div>
            <div className={stat}>
              <dt className="text-[11px] text-muted">{t("lb.profile.win")}</dt>
              <dd className="num mt-0.5 text-[17px] font-semibold">{profile.winRatePct === null ? t("lb.profile.none") : `${profile.winRatePct}%`}</dd>
            </div>
            <div className={stat}>
              <dt className="text-[11px] text-muted">{t("lb.profile.resets")}</dt>
              <dd className="num mt-0.5 text-[17px] font-semibold">{profile.resets}</dd>
            </div>
          </dl>
          {profile.rank === null && <p className="mt-3 text-[13px] text-muted">{t("lb.profile.unranked")}</p>}
          <p className="mt-4 text-[12px] leading-snug text-muted">{t("lb.profile.note")}</p>
          <p className="mt-2 rounded-md border border-amber/60 bg-panel px-3 py-2 text-[12px] leading-snug">{t("lb.note")}</p>
        </>
      )}
    </div>
  );
}
