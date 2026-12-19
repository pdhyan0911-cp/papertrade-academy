"use client";

import { useState } from "react";
import { deleteAccountFormAction } from "@/lib/auth/actions";
import { cn } from "@/lib/cn";
import { formatMoney, formatPrice, formatQty } from "@/lib/format";
import { useT, type MsgKey } from "@/lib/i18n";
import { explainRejection, explainTrade, feesTurnedLoss } from "@/lib/explain";
import { getInstrument } from "@/lib/market/instruments";
import type { OrderRow, Portfolio, PositionView, TradeRow } from "@/lib/engine/types";
import type { WalletCurrency } from "@/lib/market/types";
import { AlertsTab } from "./alerts-tab";
import { AnalyticsTab } from "./analytics-tab";
import { Delta, PctDelta, SideBadge, Tag } from "./bits";

export type Tab = "positions" | "holdings" | "orders" | "trades" | "alerts" | "analytics" | "funds";
const TABS: Tab[] = ["positions", "holdings", "orders", "trades", "alerts", "analytics", "funds"];

interface Props {
  tab: Tab;
  onTab: (t: Tab) => void;
  currency: WalletCurrency;
  portfolio: Portfolio | null;
  orders: OrderRow[] | null;
  trades: TradeRow[] | null;
  error: string | null;
  onSelect: (symbol: string) => void;
  onExit: (p: PositionView) => void;
  onCancel: (id: string) => void;
  onReset: () => void;
  /** The instrument on the chart and its latest price, for creating alerts. */
  selected: string;
  selectedPrice: number | null;
  say: (kind: "ok" | "error", text: string) => void;
}

const th = "whitespace-nowrap px-3 py-2 text-left text-[11px] font-medium text-muted";
const td = "whitespace-nowrap px-3 py-2";

function fmtTime(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
}

export function BottomPanel(props: Props) {
  const { tab, onTab, portfolio, orders, error } = props;
  const t = useT();
  const counts: Partial<Record<Tab, number>> = {
    positions: portfolio?.positions.length,
    holdings: portfolio?.holdings.length,
    orders: orders?.filter((o) => o.status === "open").length,
  };
  return (
    <section className="flex h-full min-h-0 flex-col" aria-label={t("term.portfolio")}>
      <div className="flex shrink-0 items-center gap-1 overflow-x-auto border-b border-line px-2" role="tablist">
        {TABS.map((k) => (
          <button
            key={k}
            role="tab"
            aria-selected={tab === k}
            type="button"
            onClick={() => onTab(k)}
            className={cn("relative h-10 shrink-0 px-3 text-sm", tab === k ? "font-semibold text-ink after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:bg-accent" : "text-muted hover:text-ink")}
          >
            {t(`term.tab.${k}` as MsgKey)}
            {counts[k] ? <span className="num ml-1.5 rounded bg-raised px-1.5 text-[11px] text-muted">{counts[k]}</span> : null}
          </button>
        ))}
        {error && <span className="ml-auto shrink-0 px-2 text-xs text-amber">{error === "offline" ? t("term.offline") : t("term.error")}</span>}
      </div>
      <div className="min-h-0 flex-1 overflow-auto" role="tabpanel">
        {tab === "positions" && <Positions {...props} rows={portfolio?.positions ?? null} />}
        {tab === "holdings" && <Positions {...props} rows={portfolio?.holdings ?? null} holdings />}
        {tab === "orders" && <Orders {...props} />}
        {tab === "trades" && <Trades {...props} />}
        {tab === "alerts" && <AlertsTab selected={props.selected} price={props.selectedPrice} onSelect={props.onSelect} say={props.say} onChanged={() => undefined} />}
        {tab === "analytics" && <AnalyticsTab currency={props.currency} />}
        {tab === "funds" && <Funds {...props} />}
      </div>
    </section>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="px-4 py-6 text-sm text-muted">{text}</p>;
}

function Positions({ rows, holdings, currency, onSelect, onExit }: Props & { rows: PositionView[] | null; holdings?: boolean }) {
  const t = useT();
  if (rows === null) return <Empty text={t("term.loading")} />;
  if (rows.length === 0) return <Empty text={t(holdings ? "term.none.holdings" : "term.none.positions")} />;
  const total = rows.reduce((s, r) => s + r.pnl, 0);
  return (
    <table className="w-full text-[13px]">
      <thead className="sticky top-0 bg-panel">
        <tr>
          <th className={th}>{t("term.col.instrument")}</th>
          <th className={th}>{t("term.col.product")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.qty")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.avg")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.ltp")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.pnl")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.chg")}</th>
          <th className={th} />
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => {
          const inst = getInstrument(r.symbol);
          const d = inst?.decimals ?? 2;
          return (
            <tr key={`${r.symbol}-${r.product}`} className="border-t border-line/60 hover:bg-raised/50">
              <td className={td}>
                <button type="button" className="font-medium hover:underline" onClick={() => onSelect(r.symbol)}>
                  {inst?.ticker ?? r.symbol}
                </button>
              </td>
              <td className={td}>
                <Tag>{inst?.derivative ? "NRML" : r.product === "margin" ? "MIS" : "CNC"}</Tag>
              </td>
              <td className={cn(td, "num text-right")}>{formatQty(r.quantity)}</td>
              <td className={cn(td, "num text-right")}>{formatPrice(r.avgPrice, d)}</td>
              <td className={cn(td, "num text-right")}>{formatPrice(r.ltp, d)}</td>
              <td className={cn(td, "text-right")}>
                <Delta value={r.pnl}>{formatMoney(r.pnl, currency, { sign: true })}</Delta>
              </td>
              <td className={cn(td, "text-right")}>
                <PctDelta value={r.pnlPct} />
              </td>
              <td className={cn(td, "text-right")}>
                <button type="button" onClick={() => onExit(r)} className="h-7 rounded border border-line px-2.5 text-xs font-medium hover:bg-raised">
                  {t("term.exit")}
                </button>
              </td>
            </tr>
          );
        })}
      </tbody>
      <tfoot>
        <tr className="border-t border-line">
          <td className={cn(td, "text-muted")} colSpan={5}>
            {t("term.funds.total")}
          </td>
          <td className={cn(td, "text-right font-semibold")}>
            <Delta value={total}>{formatMoney(total, currency, { sign: true })}</Delta>
          </td>
          <td colSpan={2} />
        </tr>
      </tfoot>
    </table>
  );
}

function Orders({ orders, onCancel, onSelect }: Props) {
  const t = useT();
  if (orders === null) return <Empty text={t("term.loading")} />;
  if (orders.length === 0) return <Empty text={t("term.none.orders")} />;
  return (
    <table className="w-full text-[13px]">
      <thead className="sticky top-0 bg-panel">
        <tr>
          <th className={th}>{t("term.col.time")}</th>
          <th className={th}>{t("term.col.instrument")}</th>
          <th className={th}>{t("term.col.side")}</th>
          <th className={th}>{t("term.col.type")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.qty")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.price")}</th>
          <th className={th}>{t("term.col.status")}</th>
          <th className={th} />
        </tr>
      </thead>
      <tbody>
        {orders.map((o) => {
          const inst = getInstrument(o.symbol);
          const d = inst?.decimals ?? 2;
          const price = o.avgFillPrice ?? o.limitPrice ?? o.triggerPrice;
          return (
            <tr key={o.id} className="border-t border-line/60 align-top hover:bg-raised/50">
              <td className={cn(td, "num text-muted")}>{fmtTime(o.createdAt)}</td>
              <td className={td}>
                <button type="button" className="font-medium hover:underline" onClick={() => onSelect(o.symbol)}>
                  {inst?.ticker ?? o.symbol}
                </button>
                {o.bracketRole && <span className="ml-1.5"><Tag>{o.bracketRole === "entry" ? "BO" : o.bracketRole === "target" ? "TP" : "SL"}</Tag></span>}
              </td>
              <td className={td}>
                <SideBadge side={o.side} label={o.side === "buy" ? t("term.buy") : t("term.sell")} />
              </td>
              <td className={td}>
                {t(`term.type.${o.type}` as MsgKey)} · {inst?.derivative ? "NRML" : o.product === "margin" ? "MIS" : "CNC"}
              </td>
              <td className={cn(td, "num text-right")}>
                {o.filledQuantity > 0 && o.filledQuantity < o.quantity ? `${formatQty(o.filledQuantity)}/` : ""}
                {formatQty(o.quantity)}
              </td>
              <td className={cn(td, "num text-right")}>{price !== null ? formatPrice(price, d) : "Mkt"}</td>
              <td className={td}>
                <span className={cn(o.status === "complete" && "text-up", o.status === "rejected" && "text-down", o.status === "open" && "text-amber", o.status === "cancelled" && "text-muted")}>
                  {t(`term.status.${o.status}` as MsgKey)}
                </span>
                {o.rejectReason && <span className="mt-0.5 block max-w-64 whitespace-normal text-xs text-muted">{o.rejectReason}</span>}
                {explainRejection(o.rejectReason) && (
                  <details className="mt-1 max-w-72 whitespace-normal text-xs" data-testid="why">
                    <summary className="cursor-pointer text-accent">{t("ex.why")}</summary>
                    <p className="mt-1 leading-snug text-muted">{t(`ex.rej.${explainRejection(o.rejectReason)}` as MsgKey)}</p>
                    <p className="mt-1 text-[11px] text-faint">{t("ex.label")}</p>
                  </details>
                )}
              </td>
              <td className={cn(td, "text-right")}>
                {o.status === "open" && (
                  <button type="button" onClick={() => onCancel(o.id)} className="h-7 rounded border border-line px-2.5 text-xs font-medium hover:bg-raised">
                    {t("term.cancel")}
                  </button>
                )}
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function TradeWhy({ trade, currency }: { trade: { realizedPnl: number; fees: number }; currency: WalletCurrency }) {
  const t = useT();
  const e = explainTrade(trade);
  const vars = { gross: formatMoney(e.gross, currency, { sign: true }), fees: formatMoney(e.fees, currency), net: formatMoney(e.net, currency, { sign: true }) };
  return (
    <details className="mt-1 max-w-72 whitespace-normal text-xs" data-testid="trade-why">
      <summary className="cursor-pointer text-accent">{t("ex.how")}</summary>
      <p className="mt-1 leading-snug text-muted">{t(`ex.trade.${e.kind}` as MsgKey, vars)}</p>
      {feesTurnedLoss(e) && <p className="mt-1 leading-snug text-amber">{t("ex.trade.feeLoss")}</p>}
      <p className="mt-1 text-[11px] leading-snug text-faint">{t("ex.trade.how")} {t("ex.label")}</p>
    </details>
  );
}

function Trades({ trades, currency, onSelect }: Props) {
  const t = useT();
  if (trades === null) return <Empty text={t("term.loading")} />;
  if (trades.length === 0) return <Empty text={t("term.none.trades")} />;
  return (
    <table className="w-full text-[13px]">
      <thead className="sticky top-0 bg-panel">
        <tr>
          <th className={th}>{t("term.col.time")}</th>
          <th className={th}>{t("term.col.instrument")}</th>
          <th className={th}>{t("term.col.side")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.qty")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.price")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.fees")}</th>
          <th className={cn(th, "text-right")}>{t("term.col.realised")}</th>
        </tr>
      </thead>
      <tbody>
        {trades.map((r) => {
          const inst = getInstrument(r.symbol);
          return (
            <tr key={r.id} className="border-t border-line/60 hover:bg-raised/50">
              <td className={cn(td, "num text-muted")}>{fmtTime(r.executedAt)}</td>
              <td className={td}>
                <button type="button" className="font-medium hover:underline" onClick={() => onSelect(r.symbol)}>
                  {inst?.ticker ?? r.symbol}
                </button>
                <TradeWhy trade={r} currency={currency} />
              </td>
              <td className={td}>
                <SideBadge side={r.side} label={r.side === "buy" ? t("term.buy") : t("term.sell")} />
              </td>
              <td className={cn(td, "num text-right")}>{formatQty(r.quantity)}</td>
              <td className={cn(td, "num text-right")}>{formatPrice(r.price, inst?.decimals ?? 2)}</td>
              <td className={cn(td, "num text-right text-muted")}>{formatMoney(r.fees, currency)}</td>
              <td className={cn(td, "text-right")}>
                <Delta value={r.realizedPnl}>{formatMoney(r.realizedPnl, currency, { sign: true })}</Delta>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function Funds({ portfolio, currency, onReset }: Props) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [delOpen, setDelOpen] = useState(false);
  const [delText, setDelText] = useState("");
  if (!portfolio) return <Empty text={t("term.loading")} />;
  const f = portfolio.funds;
  const rows: Array<[MsgKey, number, boolean]> = [
    ["term.funds.equity", f.equity, false],
    ["term.funds.available", f.available, false],
    ["term.funds.cash", f.cash, false],
    ["term.funds.marginUsed", f.marginUsed, false],
    ["term.funds.reserved", f.reserved, false],
    ["term.funds.holdings", f.holdingsValue, false],
    ["term.funds.unrealised", f.unrealized, true],
    ["term.funds.day", f.dayPnl, true],
    ["term.funds.total", f.totalPnl, true],
    ["term.funds.start", f.startingBalance, false],
  ];
  return (
    <div className="grid gap-6 p-4 md:grid-cols-2">
      <dl className="grid grid-cols-[1fr_auto] gap-x-6 gap-y-2 text-sm">
        {rows.map(([key, value, signed]) => (
          <div key={key} className="col-span-2 grid grid-cols-subgrid border-b border-line/60 pb-2">
            <dt className="text-muted">{t(key)}</dt>
            <dd className="num text-right">{signed ? <Delta value={value}>{formatMoney(value, currency, { sign: true })}</Delta> : formatMoney(value, currency)}</dd>
          </div>
        ))}
        <div className="col-span-2 text-right text-xs text-muted">
          {t("term.funds.total")}: <PctDelta value={f.totalReturnPct} />
        </div>
      </dl>
      <div className="flex flex-col items-start gap-3">
        {!open ? (
          <button type="button" onClick={() => setOpen(true)} className="h-9 rounded-md border border-line px-3 text-sm hover:bg-raised">
            {t("term.reset")}
          </button>
        ) : (
          <div className="flex w-full max-w-sm flex-col gap-2 rounded-md border border-down/50 bg-down-bg p-3">
            <p className="text-sm">{t("term.reset.warn")}</p>
            <input value={text} onChange={(e) => setText(e.target.value)} aria-label="RESET" autoComplete="off" className="h-9 rounded-md border border-line bg-bg px-3 text-sm" />
            <button
              type="button"
              disabled={text !== "RESET"}
              onClick={() => {
                setOpen(false);
                setText("");
                onReset();
              }}
              className="h-9 rounded-md bg-down px-3 text-sm font-semibold text-white disabled:opacity-40"
            >
              {t("term.reset.confirm")}
            </button>
          </div>
        )}
        <div className="mt-4 w-full max-w-sm border-t border-line pt-4">
          {!delOpen ? (
            <button type="button" onClick={() => setDelOpen(true)} className="text-sm text-muted underline-offset-2 hover:text-down hover:underline">
              {t("term.delete")}
            </button>
          ) : (
            <form action={deleteAccountFormAction} className="flex flex-col gap-2 rounded-md border border-down/50 bg-down-bg p-3">
              <p className="text-sm">{t("term.delete.warn")}</p>
              <input name="confirm" value={delText} onChange={(e) => setDelText(e.target.value)} aria-label="DELETE" autoComplete="off" className="h-9 rounded-md border border-line bg-bg px-3 text-sm" />
              <button type="submit" disabled={delText !== "DELETE"} className="h-9 rounded-md bg-down px-3 text-sm font-semibold text-white disabled:opacity-40">
                {t("term.delete.confirm")}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
