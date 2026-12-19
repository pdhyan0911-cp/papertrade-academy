"use client";

import Link from "next/link";
import { useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { apiSend } from "@/components/terminal/api-client";
import { usePolled } from "@/components/terminal/use-polled";
import { cn } from "@/lib/cn";
import { formatPct } from "@/lib/format";
import { useLocale } from "@/lib/i18n";

interface Row {
  userId: string;
  name: string;
  currency: "USD" | "INR";
  returnPct: number;
  rank: number | null;
  isYou: boolean;
  trades?: number;
  resets?: number;
  following?: boolean;
  disqualified?: boolean;
  final?: boolean;
  asOf: string;
}
interface BoardData {
  optIn: boolean;
  rows: Row[];
  total: number;
  contest?: { key: string; kind: "week" | "month"; endsAt: string; status: "open" | "ended" };
}
interface ContestItem {
  key: string;
  kind: "week" | "month";
  startsAt: string;
  endsAt: string;
  status: "open" | "ended";
  joined: boolean;
  entrants: number;
}

type Tab = "all" | "following" | "contests";

export function Leaderboard({ initialOptIn }: { initialOptIn: boolean }) {
  const { t, locale } = useLocale();
  const [tab, setTab] = useState<Tab>("all");
  const [optIn, setOptIn] = useState(initialOptIn);
  const [contestKey, setContestKey] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const boardUrl = tab === "contests" ? (contestKey ? `/api/leaderboard?contest=${encodeURIComponent(contestKey)}` : null) : `/api/leaderboard?scope=${tab}`;
  const board = usePolled<BoardData>(boardUrl, 60_000);
  const contests = usePolled<{ contests: ContestItem[] }>(tab === "contests" ? "/api/contests" : null, 60_000);

  const dateFmt = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  const monthFmt = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
  const when = new Intl.DateTimeFormat(locale === "hi" ? "hi-IN" : "en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  const contestName = (c: ContestItem) => (c.kind === "week" ? t("lb.contest.week", { date: dateFmt.format(new Date(c.startsAt)) }) : monthFmt.format(new Date(c.startsAt)));

  async function toggleOptIn(next: boolean) {
    setBusy(true);
    setMsg(null);
    const res = await apiSend<{ ok: boolean }>("POST", "/api/leaderboard/optin", { optIn: next });
    setBusy(false);
    if (!res.ok) return setMsg(res.error);
    setOptIn(next);
    setMsg(t("lb.optin.saved"));
    board.reload();
  }

  async function follow(row: Row) {
    const res = await apiSend<{ ok: boolean }>("POST", "/api/follow", { userId: row.userId, follow: !row.following });
    if (!res.ok) return setMsg(res.error);
    board.reload();
  }

  async function join(key: string) {
    setMsg(null);
    const res = await apiSend<{ ok: boolean }>("POST", "/api/contests", { key });
    if (!res.ok) return setMsg(res.error);
    contests.reload();
    setContestKey(key);
  }

  const tabBtn = (active: boolean) => cn("h-10 rounded-md border px-4 text-sm", active ? "border-accent bg-raised font-medium" : "border-line text-muted hover:bg-raised");
  const th = "px-2 py-1.5 font-medium";
  const rows = board.data?.rows ?? [];
  const isContest = tab === "contests";

  return (
    <div className="mx-auto flex min-h-dvh max-w-4xl flex-col px-3 pb-12 sm:px-5">
      <header className="flex items-center gap-3 py-3">
        <Link href="/app" className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:text-ink">
          ← {t("opt.back")}
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>

      <h1 className="text-2xl font-semibold tracking-tight">{t("lb.title")}</h1>

      <section className="mt-3 rounded-lg border border-line bg-panel p-3" aria-label={t("lb.optin.label")}>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={optIn} disabled={busy} onChange={(e) => void toggleOptIn(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" data-testid="lb-optin" />
          {t("lb.optin.label")}
        </label>
        <p className="mt-1.5 text-[13px] leading-snug text-muted">{t("lb.optin.body")}</p>
        {msg && (
          <p role="status" className="mt-2 text-[13px]" data-testid="lb-msg">
            {msg}
          </p>
        )}
      </section>

      <div className="mt-4 flex flex-wrap gap-2" role="group">
        {(["all", "following", "contests"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={tabBtn(tab === k)} data-testid={`lb-tab-${k}`}>
            {t(`lb.tab.${k}` as const)}
          </button>
        ))}
      </div>

      {isContest && (
        <section className="mt-4 flex flex-col gap-2" aria-label={t("lb.tab.contests")}>
          {(contests.data?.contests ?? []).map((c) => (
            <div key={c.key} className={cn("flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg border bg-panel px-3 py-2", contestKey === c.key ? "border-accent" : "border-line")} data-testid="contest">
              <div className="min-w-0 flex-1">
                <div className="text-sm font-medium">{contestName(c)}</div>
                <div className="text-[12px] text-muted">
                  {c.status === "open" ? t("lb.contest.open") : t("lb.contest.ended")} · {c.status === "open" ? t("lb.contest.endsOn", { date: dateFmt.format(new Date(c.endsAt)) }) : t("lb.contest.endedOn", { date: dateFmt.format(new Date(c.endsAt)) })} · {t("lb.contest.entrants", { n: c.entrants })}
                </div>
              </div>
              {c.status === "open" && !c.joined && (
                <button type="button" onClick={() => void join(c.key)} className="h-9 rounded-md bg-accent px-4 text-sm font-semibold text-[#031a10]" data-testid="contest-join">
                  {t("lb.contest.join")}
                </button>
              )}
              {c.joined && <span className="rounded-md border border-up/60 px-2 py-1 text-[12px]">{t("lb.contest.joined")}</span>}
              <button type="button" onClick={() => setContestKey(c.key)} aria-pressed={contestKey === c.key} className="h-9 rounded-md border border-line px-3 text-sm text-muted hover:bg-raised" data-testid="contest-view">
                {t("lb.contest.standings")}
              </button>
            </div>
          ))}
          <p className="text-[12px] leading-snug text-muted">{t("lb.contest.rules")}</p>
        </section>
      )}

      {board.error && <p role="alert" className="mt-4 text-sm text-down">{t("lb.err")}</p>}

      {(!isContest || contestKey) && (
        <div className="mt-4 overflow-x-auto rounded-lg border border-line bg-panel">
          <table className="w-full text-sm" data-testid="lb-table">
            <thead>
              <tr className="border-b border-line text-left text-[11px] text-muted">
                <th className={th}>{t("lb.col.rank")}</th>
                <th className={th}>{t("lb.col.trader")}</th>
                <th className={cn(th, "text-right")}>{t("lb.col.return")}</th>
                {!isContest && <th className={cn(th, "hidden text-right sm:table-cell")}>{t("lb.col.trades")}</th>}
                {!isContest && <th className={cn(th, "hidden text-right sm:table-cell")}>{t("lb.col.resets")}</th>}
                <th className={cn(th, "hidden text-right md:table-cell")}>{isContest ? (board.data?.rows.some((r) => r.final) ? t("lb.contest.final") : t("lb.contest.live")) : t("lb.col.updated")}</th>
                {!isContest && <th className={th} />}
              </tr>
            </thead>
            <tbody>
              {board.data === null && !board.error && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted">
                    {t("lb.loading")}
                  </td>
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.userId} className={cn("border-b border-line/60 last:border-b-0", r.isYou && "bg-raised")} data-testid="lb-row">
                  <td className="num px-2 py-2">{r.rank ?? "–"}</td>
                  <td className="px-2 py-2">
                    <Link href={`/app/traders/${r.userId}`} className="font-medium hover:underline" aria-label={`${t("lb.view")}: ${r.name}`}>
                      {r.name}
                    </Link>{" "}
                    <span className="text-[11px] text-faint">{r.currency}</span>
                    {r.isYou && <span className="ml-1.5 rounded bg-accent/20 px-1.5 py-0.5 text-[11px]">{t("lb.you")}</span>}
                    {r.disqualified && <div className="text-[12px] text-amber">{t("lb.contest.dq")}</div>}
                  </td>
                  <td className={cn("num px-2 py-2 text-right font-medium", r.returnPct > 0 ? "text-up" : r.returnPct < 0 ? "text-down" : "")}>{formatPct(r.returnPct, { sign: true })}</td>
                  {!isContest && <td className="num hidden px-2 py-2 text-right text-muted sm:table-cell">{r.trades}</td>}
                  {!isContest && <td className="num hidden px-2 py-2 text-right text-muted sm:table-cell">{r.resets}</td>}
                  <td className="hidden px-2 py-2 text-right text-[12px] text-muted md:table-cell">{when.format(new Date(r.asOf))}</td>
                  {!isContest && (
                    <td className="px-2 py-2 text-right">
                      {!r.isYou && (
                        <button type="button" onClick={() => void follow(r)} aria-pressed={!!r.following} className={cn("h-9 rounded-md border px-3 text-[13px]", r.following ? "border-accent bg-raised" : "border-line text-muted hover:bg-raised")} data-testid="lb-follow">
                          {r.following ? t("lb.following") : t("lb.follow")}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
              {board.data !== null && (rows.length === 0 || (tab === "following" && rows.every((r) => r.isYou))) && (
                <tr>
                  <td colSpan={7} className="px-3 py-6 text-center text-muted" data-testid="lb-empty">
                    {isContest ? t("lb.contest.none") : tab === "following" ? t("lb.empty.following") : t("lb.empty.all")}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <p className="mt-4 rounded-md border border-amber/60 bg-panel px-3 py-2 text-[12px] leading-snug" data-testid="lb-note">
        {t("lb.note")}
      </p>
    </div>
  );
}
