"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { getInstrument } from "@/lib/market/instruments";
import type { Quote } from "@/lib/market/types";
import { PctDelta, Tag } from "./bits";

interface Hit {
  symbol: string;
  ticker: string;
  name: string;
  exchange: string;
  tradable: boolean;
}

interface Props {
  symbols: string[] | null;
  quotes: Record<string, Quote>;
  selected: string;
  onSelect: (symbol: string) => void;
  onTrade: (symbol: string, side: "buy" | "sell") => void;
  onAdd: (symbol: string) => void;
  onRemove: (symbol: string) => void;
}

export function WatchlistPanel({ symbols, quotes, selected, onSelect, onTrade, onAdd, onRemove }: Props) {
  const t = useT();
  const [q, setQ] = useState("");
  const [result, setResult] = useState<{ q: string; hits: Hit[] } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const trimmed = q.trim();

  // Search after the person stops typing for a moment.
  useEffect(() => {
    if (!trimmed) return;
    let dead = false;
    const id = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}&limit=8`);
        const body = (await res.json()) as { results?: Hit[] };
        if (!dead && res.ok) setResult({ q: trimmed, hits: body.results ?? [] });
      } catch {
        /* the list simply does not update */
      }
    }, 180);
    return () => {
      dead = true;
      clearTimeout(id);
    };
  }, [trimmed]);

  const showResults = trimmed.length > 0 && result?.q === trimmed;
  const inList = new Set(symbols ?? []);

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Link href="/app/screener" className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-ink" data-testid="screener-link">
        {t("scr.title")}
        <span aria-hidden="true">→</span>
      </Link>
      <Link href="/app/options" className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-ink" data-testid="options-link">
        {t("opt.title")}
        <span aria-hidden="true">→</span>
      </Link>
      <Link href="/app/leaderboard" className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-ink" data-testid="leaderboard-link">
        {t("lb.title")}
        <span aria-hidden="true">→</span>
      </Link>
      <Link href="/calendar" className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2 text-[13px] text-muted hover:bg-raised hover:text-ink" data-testid="calendar-link">
        {t("cal.title")}
        <span aria-hidden="true">→</span>
      </Link>
      <div ref={boxRef} className="relative border-b border-line p-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setQ("");
          }}
          placeholder={t("term.search")}
          aria-label={t("term.search")}
          autoComplete="off"
          className="h-9 w-full rounded-md border border-line bg-bg px-3 text-sm text-ink placeholder:text-faint"
        />
        {showResults && (
          <ul className="absolute inset-x-2 top-[calc(100%-2px)] z-20 max-h-72 overflow-auto rounded-md border border-line bg-panel shadow-[var(--shadow)]" role="listbox" aria-label={t("term.search")}>
            {result.hits.length === 0 && <li className="px-3 py-3 text-sm text-muted">{t("term.search.none")}</li>}
            {result.hits.map((h) => (
              <li key={h.symbol} role="option" aria-selected={false} className="flex items-center gap-2 px-2 py-1.5 hover:bg-raised">
                <button
                  type="button"
                  className="flex min-w-0 flex-1 flex-col text-left"
                  onClick={() => {
                    onSelect(h.symbol);
                    setQ("");
                  }}
                >
                  <span className="truncate text-sm font-medium">
                    {h.ticker} <span className="text-[11px] font-normal text-faint">{h.exchange}</span>
                  </span>
                  <span className="truncate text-xs text-muted">{h.name}</span>
                </button>
                {!h.tradable && <Tag>{t("term.viewOnly")}</Tag>}
                <button
                  type="button"
                  disabled={inList.has(h.symbol)}
                  onClick={() => onAdd(h.symbol)}
                  aria-label={`${t("term.add")}: ${h.ticker}`}
                  title={t("term.add")}
                  className="grid h-7 w-7 shrink-0 place-items-center rounded border border-line text-muted hover:text-ink disabled:opacity-40"
                >
                  {inList.has(h.symbol) ? "✓" : "+"}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <ul className="min-h-0 flex-1 overflow-y-auto" aria-label={t("term.watchlist")}>
        {symbols === null && <li className="px-3 py-4 text-sm text-muted">{t("term.loading")}</li>}
        {symbols?.length === 0 && <li className="px-3 py-4 text-sm text-muted">{t("term.empty.watchlist")}</li>}
        {symbols?.map((sym) => {
          const inst = getInstrument(sym);
          if (!inst) return null;
          const quote = quotes[sym];
          return (
            <li key={sym} className={cn("group relative border-b border-line/60", selected === sym && "bg-raised")}>
              <button type="button" onClick={() => onSelect(sym)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left" aria-current={selected === sym}>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="flex items-center gap-1.5">
                    <span className="truncate text-sm font-medium">{inst.ticker}</span>
                    {quote && !quote.marketOpen && <span className="h-1.5 w-1.5 rounded-full bg-faint" title={quote.marketNote ?? t("term.closed")} aria-label={quote.marketNote ?? t("term.closed")} />}
                  </span>
                  <span className="truncate text-xs text-muted">{inst.name}</span>
                </span>
                <span className="flex flex-col items-end">
                  <span className="num text-sm">{quote ? formatPrice(quote.price, inst.decimals) : "–"}</span>
                  <span className="text-xs">{quote ? <PctDelta value={quote.changePct} arrow /> : <span className="text-faint">–</span>}</span>
                </span>
              </button>
              <div className="absolute right-1 top-1 hidden gap-1 rounded bg-raised/95 p-0.5 md:flex md:opacity-0 md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                {inst.tradable && (
                  <>
                    <button type="button" onClick={() => onTrade(sym, "buy")} className="h-6 rounded bg-up px-2 text-[11px] font-semibold text-[#031a10]" aria-label={`${t("term.buy")} ${inst.ticker}`}>
                      {t("term.buy")}
                    </button>
                    <button type="button" onClick={() => onTrade(sym, "sell")} className="h-6 rounded bg-down px-2 text-[11px] font-semibold text-white" aria-label={`${t("term.sell")} ${inst.ticker}`}>
                      {t("term.sell")}
                    </button>
                  </>
                )}
                <button type="button" onClick={() => onRemove(sym)} className="grid h-6 w-6 place-items-center rounded text-muted hover:text-ink" aria-label={`${t("term.remove")}: ${inst.ticker}`} title={t("term.remove")}>
                  ×
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
