"use client";

import { useT, type MsgKey } from "@/lib/i18n";
import { formatMoney, formatPct } from "@/lib/format";
import { CLASS_LABEL } from "@/lib/market/instruments";
import type { WalletCurrency } from "@/lib/market/types";
import type { Analytics, EquityPoint } from "@/lib/engine/analytics";
import { Delta } from "./bits";
import { usePolled } from "./use-polled";

function Tile({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border border-line bg-bg px-3 py-2">
      <dt className="text-[11px] text-muted">{label}</dt>
      <dd className="num mt-0.5 text-[15px] font-medium">{children}</dd>
    </div>
  );
}

function Curve({ points, currency, label }: { points: EquityPoint[]; currency: WalletCurrency; label: string }) {
  const W = 600;
  const H = 140;
  const pad = 6;
  const values = points.map((p) => p.equity);
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const x = (i: number) => pad + (i * (W - pad * 2)) / (points.length - 1);
  const y = (v: number) => H - pad - ((v - lo) / span) * (H - pad * 2);
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${x(i).toFixed(1)},${y(p.equity).toFixed(1)}`).join(" ");
  const up = values[values.length - 1] >= values[0];
  const summary = `${label}: ${formatMoney(values[0], currency, { decimals: 0 })} to ${formatMoney(values[values.length - 1], currency, { decimals: 0 })}`;
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={summary} className="h-36 w-full" preserveAspectRatio="none" data-testid="equity-curve">
        <path d={d} fill="none" stroke={up ? "var(--up)" : "var(--down)"} strokeWidth="2" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
      </svg>
      <div className="num mt-1 flex justify-between text-[11px] text-faint">
        <span>{formatMoney(lo, currency, { decimals: 0 })}</span>
        <span>{formatMoney(hi, currency, { decimals: 0 })}</span>
      </div>
    </div>
  );
}

export function AnalyticsTab({ currency }: { currency: WalletCurrency }) {
  const t = useT();
  const state = usePolled<Analytics>("/api/analytics", 45_000);
  const a = state.data;
  if (!a) return <p className="p-4 text-sm text-muted">{t("term.loading")}</p>;
  const money = (v: number | null, signed = true) => (v === null ? "–" : <Delta value={v}>{formatMoney(v, currency, { sign: signed })}</Delta>);

  return (
    <div className="flex flex-col gap-5 p-4" data-testid="analytics">
      {a.closed === 0 ? (
        <p className="text-sm text-muted">{t("term.an.none")}</p>
      ) : (
        <>
          {a.closed < 30 && <p className="rounded-md border border-amber/60 px-3 py-2 text-[13px] leading-snug">{t("term.an.small")}</p>}
          <dl className="grid grid-cols-2 gap-2 md:grid-cols-4">
            <Tile label={t("term.an.closed")}>{a.closed}</Tile>
            <Tile label={t("term.an.winRate")}>{a.winRate === null ? "–" : `${a.winRate.toFixed(0)}%`}</Tile>
            <Tile label={t("term.an.profitFactor")}>{a.profitFactor === null ? "–" : a.profitFactor.toFixed(2)}</Tile>
            <Tile label={t("term.an.expectancy")}>{money(a.expectancy)}</Tile>
            <Tile label={t("term.an.avgWin")}>{money(a.avgWin)}</Tile>
            <Tile label={t("term.an.avgLoss")}>{a.avgLoss === null ? "–" : <Delta value={-a.avgLoss}>{formatMoney(-a.avgLoss, currency, { sign: true })}</Delta>}</Tile>
            <Tile label={t("term.an.payoff")}>{a.payoffRatio === null ? "–" : a.payoffRatio.toFixed(2)}</Tile>
            <Tile label={t("term.an.net")}>{money(a.netRealised)}</Tile>
            <Tile label={t("term.an.best")}>{money(a.best)}</Tile>
            <Tile label={t("term.an.worst")}>{money(a.worst)}</Tile>
            <Tile label={t("term.an.fees")}>{formatMoney(a.totalFees, currency)}</Tile>
            <Tile label={t("term.an.dd")}>
              {a.maxDrawdownPct === null || a.maxDrawdownAmount === null ? "–" : `${formatPct(-a.maxDrawdownPct)} (${formatMoney(a.maxDrawdownAmount, currency, { decimals: 0 })})`}
            </Tile>
            <Tile label={t("term.an.streaks")}>
              {a.maxWinStreak} / {a.maxLossStreak}
            </Tile>
          </dl>
          <p className="text-[12px] text-muted">{t("term.an.how")}</p>
        </>
      )}

      <section aria-label={t("term.an.curve")}>
        <h3 className="mb-2 text-sm font-semibold">{t("term.an.curve")}</h3>
        {a.curve.length >= 3 ? <Curve points={a.curve} currency={currency} label={t("term.an.curve")} /> : <p className="text-sm text-muted">{t("term.an.curveNone")}</p>}
      </section>

      {a.byClass.length > 0 && (
        <section>
          <h3 className="mb-2 text-sm font-semibold">{t("term.an.byClass")}</h3>
          <table className="w-full max-w-md text-sm">
            <tbody>
              {a.byClass.map((r) => (
                <tr key={r.class} className="border-b border-line/60">
                  <td className="py-1.5">{CLASS_LABEL[r.class]}</td>
                  <td className="num py-1.5 text-muted">
                    {r.closed} {t("term.an.closedShort" as MsgKey)}
                  </td>
                  <td className="py-1.5 text-right">{money(r.netPnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}
    </div>
  );
}
