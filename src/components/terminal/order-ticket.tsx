"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { currencySymbol, formatPrice } from "@/lib/format";
import { useT, type MsgKey } from "@/lib/i18n";
import { CLASS_RULES, leverageFor, productsFor, type OrderType, type Product, type Side } from "@/lib/engine/rules";
import { expiryLabel, marginPerUnit } from "@/lib/market/derivatives";
import { getInstrument } from "@/lib/market/instruments";
import { noLiveFeed } from "@/lib/market/feeds";
import type { Quote } from "@/lib/market/types";
import { apiSend } from "./api-client";
import { usePolled } from "./use-polled";

interface Props {
  symbol: string;
  side: Side;
  onClose: () => void;
  onPlaced: (message: string) => void;
}

const TYPES: OrderType[] = ["market", "limit", "stop", "stop_limit"];

/** Parse a decimal typed by the person. Empty or junk gives null. */
function num(text: string): number | null {
  const n = Number(text.replace(/,/g, "").trim());
  return text.trim() !== "" && Number.isFinite(n) ? n : null;
}

export function OrderTicket({ symbol, side: initialSide, onClose, onPlaced }: Props) {
  const t = useT();
  const inst = getInstrument(symbol);
  const ref = useRef<HTMLDialogElement>(null);
  const products = inst ? productsFor(inst) : [];
  const [side, setSide] = useState<Side>(initialSide);
  const [product, setProduct] = useState<Product>(products[0] ?? "delivery");
  const [type, setType] = useState<OrderType>("market");
  // Derivatives are ordered in lots; everything else in units.
  const deriv = inst?.derivative;
  const [qty, setQty] = useState(inst && !inst.derivative ? String(inst.qtyStep) : "1");
  const [limit, setLimit] = useState("");
  const [trigger, setTrigger] = useState("");
  const [bracket, setBracket] = useState(false);
  const [target, setTarget] = useState("");
  const [stop, setStop] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const quoteState = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`, 10_000);
  const quote = quoteState.data?.quotes[symbol];

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);

  if (!inst) return null;
  const d = inst.decimals;
  const lev = leverageFor(inst, product);
  const needsLimit = type === "limit" || type === "stop_limit";
  const needsTrigger = type === "stop" || type === "stop_limit";
  const canBracket = product === "margin" && (type === "market" || type === "limit");
  const qtyInput = num(qty);
  const lotSize = inst.qtyStep;
  const qtyN = qtyInput === null ? null : deriv ? qtyInput * lotSize : qtyInput;
  const refPrice = (needsLimit ? num(limit) : needsTrigger ? num(trigger) : null) ?? quote?.price ?? null;
  const value = qtyN !== null && refPrice !== null ? qtyN * refPrice : null;
  const sym = currencySymbol(inst.quoteCurrency);
  const underlying = deriv ? getInstrument(deriv.underlying) : undefined;
  const marginEst =
    deriv && underlying && qtyN !== null && refPrice !== null && quote?.underlyingPrice !== undefined
      ? qtyN * marginPerUnit(deriv, underlying, side, refPrice, quote.underlyingPrice)
      : null;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    setError(null);
    if (qtyInput === null || qtyN === null || qtyN <= 0) return setError(t("term.ticket.qty"));
    if (deriv && !Number.isInteger(qtyInput)) return setError(t("term.ticket.wholeLots"));
    const body: Record<string, unknown> = { symbol, side, type, product, quantity: qtyN };
    if (needsLimit) body.limitPrice = num(limit);
    if (needsTrigger) body.triggerPrice = num(trigger);
    if (bracket && canBracket) {
      const tp = num(target);
      const sl = num(stop);
      if (tp === null || sl === null) return setError(t("term.ticket.bracket"));
      body.bracket = { target: tp, stoploss: sl };
    }
    setBusy(true);
    const res = await apiSend<{ ok: boolean; message?: string; error?: string }>("POST", "/api/order", body);
    setBusy(false);
    if (!res.ok) return setError(res.error);
    if (!res.data.ok) return setError(res.data.error ?? t("term.ticket.fail"));
    onPlaced(res.data.message ?? t("term.ticket.ok"));
    ref.current?.close();
  }

  const field = "h-10 w-full rounded-md border border-line bg-bg px-3 text-sm num text-ink";
  const label = "mb-1 block text-xs font-medium text-muted";

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) ref.current?.close();
      }}
      aria-labelledby="ticket-title"
      className="m-auto w-[min(26rem,calc(100vw-1rem))] max-h-[calc(100dvh-1rem)] overflow-auto rounded-lg border border-line bg-panel p-0 text-ink shadow-[var(--shadow)] backdrop:bg-black/60"
    >
      <form onSubmit={submit} className="flex flex-col gap-3 p-4">
        <div className={cn("-mx-4 -mt-4 flex items-center justify-between rounded-t-lg px-4 py-3", side === "buy" ? "bg-up text-[#031a10]" : "bg-down text-white")}>
          <h2 id="ticket-title" className="text-[15px] font-semibold">
            {t("term.ticket.title", { side: side === "buy" ? t("term.buy") : t("term.sell"), name: inst.ticker })}
          </h2>
          <div className="num text-sm font-medium">{quote ? `${sym}${formatPrice(quote.price, d)}` : t("term.ticket.noPrice")}</div>
        </div>

        <div className="grid grid-cols-2 gap-1 rounded-md bg-raised p-1" role="group" aria-label={`${t("term.buy")} / ${t("term.sell")}`}>
          {(["buy", "sell"] as const).map((s) => (
            <button key={s} type="button" aria-pressed={side === s} onClick={() => setSide(s)} className={cn("h-8 rounded text-sm font-semibold", side === s ? (s === "buy" ? "bg-up text-[#031a10]" : "bg-down text-white") : "text-muted")}>
              {s === "buy" ? t("term.buy") : t("term.sell")}
            </button>
          ))}
        </div>

        {products.length > 1 && (
          <div>
            <span className={label}>{t("term.ticket.product")}</span>
            <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={t("term.ticket.product")}>
              {products.map((p) => (
                <button key={p} type="button" role="radio" aria-checked={product === p} onClick={() => setProduct(p)} className={cn("h-9 rounded-md border text-sm", product === p ? "border-accent bg-raised font-medium" : "border-line text-muted")}>
                  {t(`term.product.${p}` as MsgKey)}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <span className={label}>{t("term.ticket.type")}</span>
          <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={t("term.ticket.type")}>
            {TYPES.map((k) => (
              <button key={k} type="button" role="radio" aria-checked={type === k} onClick={() => setType(k)} className={cn("h-9 rounded-md border text-[13px]", type === k ? "border-accent bg-raised font-medium" : "border-line text-muted")}>
                {t(`term.type.${k}` as MsgKey)}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div className={needsLimit || needsTrigger ? "" : "col-span-2"}>
            <label htmlFor="t-qty" className={label}>{deriv ? t("term.ticket.lots") : t("term.ticket.qty")}</label>
            <input id="t-qty" inputMode={deriv ? "numeric" : "decimal"} value={qty} onChange={(e) => setQty(e.target.value)} className={field} />
            <p className="mt-1 text-[11px] text-faint">
              {deriv ? t("term.ticket.lotInfo", { n: lotSize, total: qtyN === null ? "–" : String(qtyN) }) : t("term.ticket.lot", { n: inst.qtyStep })}
            </p>
          </div>
          {needsLimit && (
            <div>
              <label htmlFor="t-limit" className={label}>{t("term.ticket.limit")}</label>
              <input id="t-limit" inputMode="decimal" value={limit} onChange={(e) => setLimit(e.target.value)} placeholder={quote ? formatPrice(quote.price, d) : ""} className={field} />
            </div>
          )}
          {needsTrigger && (
            <div>
              <label htmlFor="t-trigger" className={label}>{t("term.ticket.trigger")}</label>
              <input id="t-trigger" inputMode="decimal" value={trigger} onChange={(e) => setTrigger(e.target.value)} placeholder={quote ? formatPrice(quote.price, d) : ""} className={field} />
            </div>
          )}
        </div>

        {canBracket && (
          <div className="flex flex-col gap-2">
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={bracket} onChange={(e) => setBracket(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              {t("term.ticket.bracket")}
            </label>
            {bracket && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label htmlFor="t-target" className={label}>{t("term.ticket.target")}</label>
                  <input id="t-target" inputMode="decimal" value={target} onChange={(e) => setTarget(e.target.value)} className={field} />
                </div>
                <div>
                  <label htmlFor="t-stop" className={label}>{t("term.ticket.stoploss")}</label>
                  <input id="t-stop" inputMode="decimal" value={stop} onChange={(e) => setStop(e.target.value)} className={field} />
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex items-center justify-between rounded-md bg-raised px-3 py-2 text-sm">
          <span className="text-muted">{t("term.ticket.est")}</span>
          <span className="num font-medium">{value !== null ? `${sym}${formatPrice(value, 2)}` : "–"}</span>
        </div>
        {deriv && (
          <div className="flex items-center justify-between rounded-md bg-raised px-3 py-2 text-sm">
            <span className="text-muted">{t("term.ticket.margin")}</span>
            <span className="num font-medium" data-testid="ticket-margin">{marginEst !== null ? `${sym}${formatPrice(marginEst, 2)}` : "–"}</span>
          </div>
        )}

        <ul className="flex flex-col gap-1 text-xs text-muted">
          {deriv && <li>{t("term.ticket.deriv.model")}</li>}
          {deriv && <li>{t("term.ticket.deriv.expiry", { date: expiryLabel(deriv.expiry) })}</li>}
          {deriv && (deriv.kind === "future" || side === "sell") && <li className="text-amber">{t("term.ticket.deriv.risk")}</li>}
          {lev > 1 && <li>{t("term.ticket.leverage", { n: CLASS_RULES[inst.class].leverage })}</li>}
          {quote && quote.source === "demo" ? <li>{t(noLiveFeed(inst) ? "term.ticket.demo.nofeed" : "term.ticket.demo")}</li> : quote ? <li>{t("term.ticket.delayed", { n: quote.delayMin })}</li> : null}
          {quote && !quote.marketOpen && <li className="text-amber">{quote.marketNote ? `${t("term.holiday", { name: quote.marketNote })}. ` : ""}{t("term.ticket.closedNote")}</li>}
          {quote && quote.marketOpen && quote.marketNote && <li className="text-amber">{quote.marketNote}</li>}
        </ul>

        {error && (
          <p role="alert" className="rounded-md border border-down/50 bg-down-bg px-3 py-2 text-sm">
            <strong>{t("term.ticket.fail")}.</strong> {error}
          </p>
        )}

        <div className="grid grid-cols-[1fr_auto] gap-2">
          <button type="submit" disabled={busy} className={cn("h-11 rounded-md text-sm font-semibold disabled:opacity-60", side === "buy" ? "bg-up text-[#031a10]" : "bg-down text-white")}>
            {busy ? t("term.ticket.placing") : t("term.ticket.submit", { side: side === "buy" ? t("term.buy") : t("term.sell") })}
          </button>
          <button type="button" onClick={() => ref.current?.close()} className="h-11 rounded-md border border-line px-4 text-sm text-muted hover:text-ink">
            {t("term.ticket.cancel")}
          </button>
        </div>
      </form>
    </dialog>
  );
}
