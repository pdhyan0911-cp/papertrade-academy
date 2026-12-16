"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { PctDelta } from "@/components/terminal/bits";
import { setSelected } from "@/components/terminal/selection-store";
import { usePolled } from "@/components/terminal/use-polled";
import { cn } from "@/lib/cn";
import { formatPct, formatPrice } from "@/lib/format";
import { useT, type MsgKey } from "@/lib/i18n";
import { INSTRUMENTS } from "@/lib/market/instruments";
import type { AssetClass, Quote } from "@/lib/market/types";
import { groupForHeatmap, heatStrength, rangePosition, screen, type ScreenRow, type SortKey } from "@/lib/screener";

const ALL = INSTRUMENTS;
// The quotes endpoint answers up to 60 symbols at a time.
const CHUNKS = [0, 1, 2].map((i) => ALL.filter((_, n) => n % 3 === i).map((x) => x.symbol));
const CLASSES: AssetClass[] = ["equity_in", "equity_us", "crypto", "forex", "commodity", "index"];
const MOVES = [0, 1, 2, 3, 5];

function useAllQuotes() {
  const a = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(CHUNKS[0].join(","))}`, 30_000);
  const b = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(CHUNKS[1].join(","))}`, 30_000);
  const c = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(CHUNKS[2].join(","))}`, 30_000);
  const loaded = !!(a.data && b.data && c.data);
  const quotes = { ...(a.data?.quotes ?? {}), ...(b.data?.quotes ?? {}), ...(c.data?.quotes ?? {}) };
  return { quotes, loaded, any: Object.keys(quotes).length > 0, failed: !!(a.error || b.error || c.error) };
}

function heatBg(pct: number): string {
  const s = heatStrength(pct);
  if (s === 0) return "var(--raised)";
  return `color-mix(in srgb, var(${pct > 0 ? "--up" : "--down"}) ${Math.round(s * 100)}%, var(--panel))`;
}

export function Screener() {
  const t = useT();
  const router = useRouter();
  const { quotes, loaded, any, failed } = useAllQuotes();
  const [view, setView] = useState<"table" | "heat">("table");
  const [cls, setCls] = useState<AssetClass | undefined>(undefined);
  const [text, setText] = useState("");
  const [sort, setSort] = useState<SortKey>("gainers");
  const [minMove, setMinMove] = useState(0);

  const rows: ScreenRow[] = useMemo(() => ALL.map((inst) => ({ inst, quote: quotes[inst.symbol] ?? null })), [quotes]);
  const shown = useMemo(() => screen(rows, { cls, text, sort, minMovePct: minMove }), [rows, cls, text, sort, minMove]);
  const groups = useMemo(() => groupForHeatmap(shown), [shown]);
  const hasDemo = Object.values(quotes).some((q) => q.source === "demo");

  const open = (symbol: string) => {
    setSelected(symbol);
    router.push("/app");
  };

  const chip = (active: boolean) => cn("h-9 shrink-0 rounded-full border px-3 text-[13px]", active ? "border-accent bg-raised font-medium text-ink" : "border-line text-muted hover:bg-raised");

  return (
    <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-3 pb-10 sm:px-5">
      <header className="flex items-center gap-3 py-3">
        <Link href="/app" className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:text-ink">
          ← {t("scr.back")}
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>

      <h1 className="text-2xl font-semibold tracking-tight">{t("scr.title")}</h1>
      <p className="mt-1 text-[13px] text-muted">{t("scr.delay")}</p>
      {hasDemo && <p className="mt-1 text-[13px] text-amber">{t("scr.demo")}</p>}
      {failed && !any && (
        <p role="alert" className="mt-2 text-[13px] text-down">
          {t("scr.error")}
        </p>
      )}

      <div className="mt-4 flex gap-1.5 overflow-x-auto pb-1" role="group" aria-label={t("scr.view")}>
        {(["table", "heat"] as const).map((v) => (
          <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={chip(view === v)}>
            {t(v === "table" ? "scr.view.table" : "scr.view.heat")}
          </button>
        ))}
        <span className="mx-1 w-px shrink-0 bg-line" aria-hidden="true" />
        <button type="button" aria-pressed={cls === undefined} onClick={() => setCls(undefined)} className={chip(cls === undefined)}>
          {t("scr.class.all")}
        </button>
        {CLASSES.map((c) => (
          <button key={c} type="button" aria-pressed={cls === c} onClick={() => setCls(c)} className={chip(cls === c)}>
            {t(`scr.class.${c}` as MsgKey)}
          </button>
        ))}
      </div>

      <div className="mt-3 flex flex-wrap items-end gap-3">
        <label className="flex min-w-48 flex-1 flex-col gap-1 text-[12px] text-muted">
          {t("scr.search")}
          <input value={text} onChange={(e) => setText(e.target.value)} className="h-10 rounded-md border border-line bg-panel px-3 text-sm text-ink" autoComplete="off" data-testid="scr-search" />
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-muted">
          {t("scr.sort")}
          <select value={sort} onChange={(e) => setSort(e.target.value as SortKey)} className="h-10 rounded-md border border-line bg-panel px-2 text-sm text-ink" data-testid="scr-sort">
            {(["gainers", "losers", "name"] as const).map((k) => (
              <option key={k} value={k}>
                {t(`scr.sort.${k}` as MsgKey)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1 text-[12px] text-muted">
          {t("scr.minMove")}
          <select value={minMove} onChange={(e) => setMinMove(Number(e.target.value))} className="h-10 rounded-md border border-line bg-panel px-2 text-sm text-ink" data-testid="scr-min">
            {MOVES.map((m) => (
              <option key={m} value={m}>
                {m === 0 ? t("scr.minMove.any") : `${m}%`}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="num mt-3 text-[12px] text-faint" aria-live="polite" data-testid="scr-count">
        {loaded ? t("scr.count", { n: shown.length }) : t("scr.loading")}
      </p>

      {view === "table" ? (
        <div className="mt-2 overflow-x-auto rounded-lg border border-line bg-panel">
          <table className="w-full text-sm" data-testid="scr-table">
            <thead>
              <tr className="border-b border-line text-left text-[11px] text-muted">
                <th className="px-3 py-2 font-medium">{t("scr.col.name")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("scr.col.price")}</th>
                <th className="px-3 py-2 text-right font-medium">{t("scr.col.change")}</th>
                <th className="hidden px-3 py-2 font-medium sm:table-cell">{t("scr.col.range")}</th>
              </tr>
            </thead>
            <tbody>
              {shown.map(({ inst, quote }) => {
                const pos = quote ? rangePosition(quote) : null;
                return (
                  <tr key={inst.symbol} className="border-b border-line/60 last:border-b-0 hover:bg-raised" data-testid="scr-row">
                    <td className="px-3 py-2">
                      <button type="button" onClick={() => open(inst.symbol)} aria-label={t("scr.open", { symbol: inst.ticker })} className="text-left">
                        <span className="font-medium">{inst.ticker}</span>
                        <span className="block max-w-36 truncate text-[12px] text-muted sm:max-w-64">{inst.name}</span>
                      </button>
                    </td>
                    <td className="num px-3 py-2 text-right">{quote ? formatPrice(quote.price, inst.decimals) : "–"}</td>
                    <td className="px-3 py-2 text-right">{quote ? <PctDelta value={quote.changePct} arrow /> : "–"}</td>
                    <td className="hidden px-3 py-2 sm:table-cell">
                      {pos !== null && (
                        <span
                          className="relative block h-1.5 w-28 rounded-full bg-raised"
                          role="img"
                          aria-label={t("scr.rangeLabel", { pct: Math.round(pos * 100) })}
                        >
                          <span className="absolute top-1/2 h-3 w-1 -translate-y-1/2 rounded-sm bg-ink" style={{ left: `calc(${pos * 100}% - 2px)` }} />
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {loaded && shown.length === 0 && <p className="px-3 py-6 text-sm text-muted">{t("scr.none")}</p>}
        </div>
      ) : (
        <div className="mt-2 flex flex-col gap-5" data-testid="scr-heat">
          <p className="text-[12px] text-muted">{t("scr.legend")}</p>
          {groups.map((g) => (
            <section key={g.key} aria-label={g.label}>
              <h2 className="mb-1.5 text-[13px] font-semibold text-muted">{g.label}</h2>
              <ul className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-1.5">
                {g.rows.map(({ inst, quote }) => (
                  <li key={inst.symbol}>
                    <button
                      type="button"
                      onClick={() => open(inst.symbol)}
                      aria-label={t("scr.open", { symbol: inst.ticker })}
                      data-testid="scr-tile"
                      className="flex h-16 w-full flex-col items-start justify-center rounded-md border border-line/60 px-2 text-left hover:brightness-110"
                      style={{ background: quote ? heatBg(quote.changePct) : "var(--raised)" }}
                    >
                      <span className="max-w-full truncate text-[13px] font-semibold">{inst.ticker}</span>
                      <span className="num text-[12px]">{quote ? `${quote.changePct > 0 ? "▲" : quote.changePct < 0 ? "▼" : ""} ${formatPct(quote.changePct)}`.trim() : "–"}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
          {loaded && shown.length === 0 && <p className="text-sm text-muted">{t("scr.none")}</p>}
        </div>
      )}
    </div>
  );
}
