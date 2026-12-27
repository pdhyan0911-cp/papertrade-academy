"use client";

import { useCallback, useMemo, useState, useSyncExternalStore } from "react";
import { PriceChart } from "@/components/chart/price-chart";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { useT } from "@/lib/i18n";
import { HEADER_INDICES, getInstrument } from "@/lib/market/instruments";
import { exchangeTimeZone } from "@/lib/market/hours";
import { noLiveFeed } from "@/lib/market/feeds";
import type { OrderRow, Portfolio, PositionView, TradeRow } from "@/lib/engine/types";
import type { Quote, WalletCurrency } from "@/lib/market/types";
import { apiSend } from "./api-client";
import { BottomPanel, type Tab } from "./bottom-panel";
import { PctDelta, Tag } from "./bits";
import { OrderTicket } from "./order-ticket";
import { getSelected, setSelected, subscribeSelected } from "./selection-store";
import { TopBar } from "./top-bar";
import { usePolled } from "./use-polled";
import { WatchlistPanel } from "./watchlist-panel";

type Pane = "watch" | "chart" | "portfolio";

interface Props {
  displayName: string;
  currency: WalletCurrency;
}

export function Terminal({ displayName, currency }: Props) {
  const t = useT();
  const fallback = currency === "INR" ? "NSE:RELIANCE" : "NASDAQ:AAPL";
  const selected = useSyncExternalStore(subscribeSelected, () => getSelected(fallback), () => fallback);
  const [pane, setPane] = useState<Pane>("chart");
  const [tab, setTab] = useState<Tab>("positions");
  const [ticket, setTicket] = useState<{ symbol: string; side: "buy" | "sell" } | null>(null);
  const [toast, setToast] = useState<{ kind: "ok" | "error"; text: string; id: number } | null>(null);

  const watch = usePolled<{ symbols: string[] }>("/api/watchlist", 60_000);
  const portfolioState = usePolled<Portfolio>("/api/portfolio", 15_000);
  const ordersState = usePolled<{ orders: OrderRow[] }>("/api/orders?limit=100", 15_000);
  const tradesState = usePolled<{ trades: TradeRow[] }>("/api/trades", 30_000);

  const watchSymbols = watch.data?.symbols ?? null;
  const portfolio = portfolioState.data;

  // Everything that needs a live price, fetched in one request.
  const quoteSymbols = useMemo(() => {
    const set = new Set<string>([selected, ...HEADER_INDICES, ...(watchSymbols ?? [])]);
    for (const p of portfolio?.positions ?? []) set.add(p.symbol);
    for (const h of portfolio?.holdings ?? []) set.add(h.symbol);
    return [...set].slice(0, 60);
  }, [selected, watchSymbols, portfolio]);
  const quotesState = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(quoteSymbols.join(","))}`, 15_000);
  const quotes = quotesState.data?.quotes ?? {};

  const say = useCallback((kind: "ok" | "error", text: string) => {
    const id = Date.now();
    setToast({ kind, text, id });
    setTimeout(() => setToast((cur) => (cur && cur.id === id ? null : cur)), 6000);
  }, []);

  const reloadPortfolio = portfolioState.reload;
  const reloadOrders = ordersState.reload;
  const reloadTrades = tradesState.reload;
  const refreshAll = useCallback(() => {
    reloadPortfolio();
    reloadOrders();
    reloadTrades();
  }, [reloadPortfolio, reloadOrders, reloadTrades]);

  const select = useCallback((symbol: string) => {
    setSelected(symbol);
    setPane("chart");
  }, []);

  const reloadWatch = watch.reload;
  const addToList = useCallback(
    async (symbol: string) => {
      const res = await apiSend("POST", "/api/watchlist", { symbol, list: 1 });
      if (!res.ok) say("error", res.error);
      reloadWatch();
    },
    [say, reloadWatch],
  );
  const removeFromList = useCallback(
    async (symbol: string) => {
      const res = await apiSend("DELETE", "/api/watchlist", { symbol, list: 1 });
      if (!res.ok) say("error", res.error);
      reloadWatch();
    },
    [say, reloadWatch],
  );

  const exit = useCallback(
    async (p: PositionView) => {
      const res = await apiSend<{ ok: boolean; message?: string; error?: string }>("POST", "/api/order", {
        symbol: p.symbol,
        side: p.quantity > 0 ? "sell" : "buy",
        type: "market",
        product: p.product,
        quantity: Math.abs(p.quantity),
      });
      if (!res.ok) say("error", res.error);
      else if (!res.data.ok) say("error", res.data.error ?? t("term.ticket.fail"));
      else say("ok", res.data.message ?? t("term.ticket.ok"));
      refreshAll();
    },
    [refreshAll, say, t],
  );

  const cancel = useCallback(
    async (id: string) => {
      const res = await apiSend<{ ok: boolean; message?: string; error?: string }>("DELETE", `/api/orders/${id}`);
      if (!res.ok) say("error", res.error);
      else say(res.data.ok ? "ok" : "error", res.data.ok ? t("term.cancelled") : (res.data.error ?? t("term.ticket.fail")));
      refreshAll();
    },
    [refreshAll, say, t],
  );

  const reset = useCallback(async () => {
    const res = await apiSend("POST", "/api/account/reset", { confirm: "RESET" });
    say(res.ok ? "ok" : "error", res.ok ? t("term.reset.done") : res.error);
    refreshAll();
    setTab("positions");
  }, [refreshAll, say, t]);

  const inst = getInstrument(selected) ?? getInstrument(fallback)!;
  const quote = quotes[inst.symbol];
  const listed = (watchSymbols ?? []).includes(inst.symbol);
  const loadError = portfolioState.error;

  const paneClass = (p: Pane) => cn("min-h-0 min-w-0", pane === p ? "flex flex-col" : "hidden", "md:flex md:flex-col");

  return (
    <div className="flex h-dvh flex-col bg-bg">
      <TopBar name={displayName} currency={currency} quotes={quotes} portfolio={portfolio} selected={inst.symbol} onSelect={select} />

      <div className="grid min-h-0 flex-1 md:grid-cols-[19rem_1fr]">
        <aside className={cn(paneClass("watch"), "border-r border-line bg-panel")} aria-label={t("term.watchlist")}>
          <WatchlistPanel symbols={watchSymbols} quotes={quotes} selected={inst.symbol} onSelect={select} onTrade={(symbol, side) => setTicket({ symbol, side })} onAdd={addToList} onRemove={removeFromList} />
        </aside>

        <div className="grid min-h-0 min-w-0 md:grid-rows-[minmax(0,1fr)_minmax(0,16rem)]">
          <section className={cn(paneClass("chart"))} aria-label={t("term.chart")}>
            <div className="flex shrink-0 items-center gap-3 border-b border-line px-3 py-1.5">
              <div className="min-w-0">
                <h1 className="flex items-center gap-2 truncate text-[15px] font-semibold">
                  {inst.ticker}
                  <span className="truncate text-xs font-normal text-muted">{inst.name} · {inst.exchange}</span>
                </h1>
                <div className="flex items-center gap-2 text-[13px]">
                  <span className="num font-medium">{quote ? formatPrice(quote.price, inst.decimals) : "–"}</span>
                  {quote && <PctDelta value={quote.changePct} arrow />}
                  {quote && !quote.marketOpen && <Tag>{quote.marketNote ? t("term.holiday", { name: quote.marketNote }) : t("term.closed")}</Tag>}
                  {quote && (quote.source === "demo" ? <Tag tone="amber">{t(noLiveFeed(inst) ? "term.demo.nofeed" : "term.demo")}</Tag> : <Tag>{t("term.delayed", { n: quote.delayMin })}</Tag>)}
                </div>
              </div>
              <div className="ml-auto flex items-center gap-1.5">
                <button type="button" onClick={() => (listed ? removeFromList(inst.symbol) : addToList(inst.symbol))} aria-pressed={listed} aria-label={listed ? t("term.remove") : t("term.add")} title={listed ? t("term.remove") : t("term.add")} className={cn("grid h-9 w-9 place-items-center rounded-md border border-line text-lg leading-none", listed ? "text-amber" : "text-muted hover:text-ink")}>
                  {listed ? "★" : "☆"}
                </button>
                {inst.tradable ? (
                  <>
                    <button type="button" onClick={() => setTicket({ symbol: inst.symbol, side: "buy" })} className="h-9 rounded-md bg-up px-4 text-sm font-semibold text-[#031a10] hover:brightness-110">{t("term.buy")}</button>
                    <button type="button" onClick={() => setTicket({ symbol: inst.symbol, side: "sell" })} className="h-9 rounded-md bg-down px-4 text-sm font-semibold text-white hover:brightness-110">{t("term.sell")}</button>
                  </>
                ) : (
                  <Tag>{t("term.viewOnly")}</Tag>
                )}
              </div>
            </div>
            <PriceChart key={inst.symbol} symbol={inst.symbol} name={inst.ticker} decimals={inst.decimals} timeZone={exchangeTimeZone(inst.exchange)} className="min-h-0 flex-1" />
          </section>

          <div className={cn(paneClass("portfolio"), "border-t border-line bg-panel")}>
            <BottomPanel
              tab={tab}
              onTab={setTab}
              currency={currency}
              portfolio={portfolio}
              orders={ordersState.data?.orders ?? null}
              trades={tradesState.data?.trades ?? null}
              error={loadError}
              onSelect={select}
              onExit={exit}
              onCancel={cancel}
              onReset={reset}
              selected={selected}
              selectedPrice={quotes[selected]?.price ?? null}
              say={say}
            />
          </div>
        </div>
      </div>

      <p className="hidden shrink-0 border-t border-line bg-panel px-3 py-1 text-[11px] text-muted md:block">{t("term.notice")}</p>

      <nav className="grid shrink-0 grid-cols-3 border-t border-line bg-panel md:hidden" aria-label="Sections">
        {(["watch", "chart", "portfolio"] as const).map((p) => (
          <button key={p} type="button" aria-current={pane === p} onClick={() => setPane(p)} className={cn("h-12 text-sm", pane === p ? "border-t-2 border-accent font-semibold text-ink" : "text-muted")}>
            {t(p === "watch" ? "term.watchlist" : p === "chart" ? "term.chart" : "term.portfolio")}
          </button>
        ))}
      </nav>

      {ticket && (
        <OrderTicket
          key={`${ticket.symbol}-${ticket.side}`}
          symbol={ticket.symbol}
          side={ticket.side}
          onClose={() => setTicket(null)}
          onPlaced={(message) => {
            say("ok", message);
            refreshAll();
            setTab("orders");
          }}
        />
      )}

      <div className="pointer-events-none fixed inset-x-0 bottom-16 z-50 flex justify-center px-3 md:bottom-8" aria-live="polite">
        {toast && (
          <div role="status" className={cn("pointer-events-auto max-w-md rounded-md border px-3 py-2 text-sm shadow-[var(--shadow)]", toast.kind === "ok" ? "border-up/60 bg-panel" : "border-down/60 bg-panel")}>
            <span aria-hidden="true">{toast.kind === "ok" ? "✓ " : "✗ "}</span>
            {toast.text}
          </div>
        )}
      </div>

    </div>
  );
}
