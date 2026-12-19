"use client";

import Link from "next/link";
import { useState } from "react";
import { OrderTicket } from "@/components/terminal/order-ticket";
import { usePolled } from "@/components/terminal/use-polled";
import type { Side } from "@/lib/engine/rules";
import { cn } from "@/lib/cn";
import { currencySymbol, formatPrice } from "@/lib/format";
import { useT } from "@/lib/i18n";
import {
  contractSymbol,
  contractTicker,
  derivativeMarket,
  expiryLabel,
  listedExpiries,
  lotSize,
  strikeGrid,
  strikeWithinBand,
  supportsFutures,
  type ContractRef,
  type DerivMarket,
} from "@/lib/market/derivatives";
import { INSTRUMENTS, getInstrument } from "@/lib/market/instruments";
import type { Quote, WalletCurrency } from "@/lib/market/types";

const ELIGIBLE = INSTRUMENTS.filter((i) => derivativeMarket(i) !== null);
const IN_LIST = ELIGIBLE.filter((i) => derivativeMarket(i) === "IN");
const US_LIST = ELIGIBLE.filter((i) => derivativeMarket(i) === "US");

/** How many strikes to list on each side of the price. */
const EACH_SIDE = 8;

interface Pick {
  symbol: string;
  side: Side;
}

function BuySell({ name, onPick, t }: { name: string; onPick: (side: Side) => void; t: ReturnType<typeof useT> }) {
  const base = "h-10 w-8 rounded-md text-[13px] font-semibold sm:w-9";
  return (
    <span className="inline-flex gap-0.5 sm:gap-1">
      <button type="button" onClick={() => onPick("buy")} aria-label={t("opt.trade.buyAria", { name })} className={cn(base, "bg-up text-[#031a10]")}>
        {t("opt.trade.b")}
      </button>
      <button type="button" onClick={() => onPick("sell")} aria-label={t("opt.trade.sellAria", { name })} className={cn(base, "bg-down text-white")}>
        {t("opt.trade.s")}
      </button>
    </span>
  );
}

export function TradeChain({ currency }: { currency: WalletCurrency }) {
  const t = useT();
  // Read once, so the list of expiries does not change under the person's hands.
  const [now] = useState(() => new Date());
  const [symbol, setSymbol] = useState(currency === "INR" ? "INDEX:NIFTY50" : "NASDAQ:AAPL");
  const u = getInstrument(symbol) ?? ELIGIBLE[0];
  const market = derivativeMarket(u) as DerivMarket;
  const expiries = listedExpiries(market, now, 4);
  const [expiry, setExpiry] = useState(() => {
    const first = getInstrument(currency === "INR" ? "INDEX:NIFTY50" : "NASDAQ:AAPL");
    const m = first ? derivativeMarket(first) : null;
    return m ? (listedExpiries(m, now, 4)[0]?.expiry ?? "") : "";
  });
  const [pick, setPick] = useState<Pick | null>(null);
  const [placed, setPlaced] = useState<string | null>(null);

  const chosen = expiries.find((e) => e.expiry === expiry) ?? expiries[0];
  const lot = lotSize(u, market);
  const sym = currencySymbol(u.quoteCurrency);
  const fmt = (v: number | undefined) => (v === undefined ? "–" : formatPrice(v, 2));

  const spotState = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(u.symbol)}`, 15_000);
  const spot = spotState.data?.quotes[u.symbol]?.price ?? null;

  const strikes = spot ? strikeGrid(u, spot, EACH_SIDE).filter((k) => strikeWithinBand(k, spot)) : [];
  const atm = strikes.length ? strikes.reduce((b, k) => (Math.abs(k - (spot ?? 0)) < Math.abs(b - (spot ?? 0)) ? k : b), strikes[0]) : null;

  const ref = (kind: "option" | "future", k?: number, right?: "C" | "P"): ContractRef => ({
    kind,
    underlying: u.symbol,
    expiry: chosen?.expiry ?? "",
    ...(kind === "option" ? { strike: k, right } : {}),
  });
  const symFor = (kind: "option" | "future", k?: number, right?: "C" | "P") => contractSymbol(ref(kind, k, right));
  const nameFor = (kind: "option" | "future", k?: number, right?: "C" | "P") => contractTicker(ref(kind, k, right), u, market);

  const futureSymbol = supportsFutures(market) && chosen ? symFor("future") : null;
  const chainSymbols = chosen
    ? [...(futureSymbol ? [futureSymbol] : []), ...strikes.flatMap((k) => [symFor("option", k, "C"), symFor("option", k, "P")])]
    : [];
  const chainState = usePolled<{ quotes: Record<string, Quote> }>(chainSymbols.length ? `/api/quotes?symbols=${encodeURIComponent(chainSymbols.join(","))}` : null, 15_000);
  const px = (s: string) => chainState.data?.quotes[s]?.price;

  function changeUnderlying(next: string) {
    const nu = getInstrument(next);
    const nm = nu ? derivativeMarket(nu) : null;
    setSymbol(next);
    if (nm) setExpiry(listedExpiries(nm, now, 4)[0]?.expiry ?? "");
  }

  const field = "h-10 rounded-md border border-line bg-panel px-2 text-sm text-ink";
  const label = "flex flex-col gap-1 text-[12px] text-muted";

  return (
    <section className="mt-4 flex flex-col gap-4" aria-label={t("opt.tab.trade")}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <label className={label}>
          {t("opt.trade.underlying")}
          <select value={u.symbol} onChange={(e) => changeUnderlying(e.target.value)} className={field} data-testid="trade-underlying">
            <optgroup label={t("opt.trade.group.in")}>
              {IN_LIST.map((i) => (
                <option key={i.symbol} value={i.symbol}>
                  {i.ticker}
                </option>
              ))}
            </optgroup>
            <optgroup label={t("opt.trade.group.us")}>
              {US_LIST.map((i) => (
                <option key={i.symbol} value={i.symbol}>
                  {i.ticker}
                </option>
              ))}
            </optgroup>
          </select>
        </label>
        <label className={label}>
          {t("opt.trade.expiry")}
          <select value={chosen?.expiry ?? ""} onChange={(e) => setExpiry(e.target.value)} className={field} data-testid="trade-expiry">
            {expiries.map((e) => (
              <option key={e.expiry} value={e.expiry}>
                {e.dateKnown ? expiryLabel(e.expiry) : t("opt.trade.unconfirmed", { date: expiryLabel(e.expiry) })}
              </option>
            ))}
          </select>
        </label>
      </div>

      <p className="num text-sm" data-testid="trade-spot">
        <span className="text-muted">{t("opt.spot")}: </span>
        {spot === null ? t("opt.loading") : <strong>{`${sym}${formatPrice(spot, 2)}`}</strong>} <span className="text-faint">({u.name}) · {t("opt.trade.lot", { n: lot })}</span>
      </p>

      {placed && (
        <p role="status" className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-md border border-up/60 bg-panel px-3 py-2 text-sm" data-testid="trade-placed">
          <span>
            <span aria-hidden="true">✓ </span>
            {placed}
          </span>
          <Link href="/app" className="underline">
            {t("opt.trade.view")}
          </Link>
        </p>
      )}

      {futureSymbol && (
        <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-panel px-3 py-2" data-testid="trade-future">
          <div className="min-w-0">
            <div className="truncate text-sm font-medium">{nameFor("future")}</div>
            <div className="text-[12px] text-muted">{t("opt.trade.future")}</div>
          </div>
          <div className="flex items-center gap-3">
            <span className="num text-sm" data-testid="trade-future-price">{fmt(px(futureSymbol))}</span>
            <BuySell name={nameFor("future")} onPick={(side) => setPick({ symbol: futureSymbol, side })} t={t} />
          </div>
        </div>
      )}
      {!futureSymbol && <p className="text-[12px] text-muted">{t("opt.trade.noFuture")}</p>}

      <div className="overflow-x-auto rounded-lg border border-line bg-panel">
        <table className="w-full text-sm" data-testid="trade-chain">
          <thead>
            <tr className="text-[11px] text-muted">
              <th colSpan={2} className="border-b border-line px-2 py-1.5 text-center font-semibold text-up">
                {t("opt.calls")}
              </th>
              <th className="border-b border-line" />
              <th colSpan={2} className="border-b border-line px-2 py-1.5 text-center font-semibold text-down">
                {t("opt.puts")}
              </th>
            </tr>
          </thead>
          <tbody>
            {strikes.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted">
                  {t("opt.loading")}
                </td>
              </tr>
            )}
            {strikes.map((k) => {
              const cs = symFor("option", k, "C");
              const ps = symFor("option", k, "P");
              return (
                <tr key={k} className={cn("border-b border-line/60 last:border-b-0", k === atm && "font-semibold")} data-testid="trade-row">
                  <td className={cn("num px-1 py-1 text-right sm:px-2", spot !== null && k < spot && "bg-up-bg")} data-testid="trade-call-price">{fmt(px(cs))}</td>
                  <td className={cn("px-1 py-1 sm:px-2", spot !== null && k < spot && "bg-up-bg")}>
                    <BuySell name={nameFor("option", k, "C")} onPick={(side) => setPick({ symbol: cs, side })} t={t} />
                  </td>
                  <td className={cn("num px-1 py-1 text-center sm:px-2", k === atm && "bg-raised")}>{formatPrice(k, k < 10 ? 2 : 0)}</td>
                  <td className={cn("num px-1 py-1 text-right sm:px-2", spot !== null && k > spot && "bg-down-bg")} data-testid="trade-put-price">{fmt(px(ps))}</td>
                  <td className={cn("px-1 py-1 sm:px-2", spot !== null && k > spot && "bg-down-bg")}>
                    <BuySell name={nameFor("option", k, "P")} onPick={(side) => setPick({ symbol: ps, side })} t={t} />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="-mt-2 text-[11px] text-faint">{t("opt.trade.prices")}. {t("opt.chain.note")}</p>

      <ul className="flex flex-col gap-2 text-[12px] leading-snug text-muted" data-testid="trade-notes">
        <li>{t("opt.trade.note.model")}</li>
        <li>{t("opt.trade.note.lots")}</li>
        <li>{t("opt.trade.note.settle")}</li>
        <li className="text-amber">{t("opt.trade.note.risk")}</li>
        {chosen && !chosen.dateKnown && <li>{t("opt.trade.note.dates")}</li>}
      </ul>

      {pick && (
        <OrderTicket
          key={`${pick.symbol}-${pick.side}`}
          symbol={pick.symbol}
          side={pick.side}
          onClose={() => setPick(null)}
          onPlaced={(message) => setPlaced(message)}
        />
      )}
    </section>
  );
}
