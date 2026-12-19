"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { LocaleToggle } from "@/components/locale-toggle";
import { ThemeToggle } from "@/components/theme-toggle";
import { usePolled } from "@/components/terminal/use-polled";
import { cn } from "@/lib/cn";
import { formatPrice } from "@/lib/format";
import { useT, type MsgKey } from "@/lib/i18n";
import { INSTRUMENTS, getInstrument } from "@/lib/market/instruments";
import type { AssetClass, Quote, WalletCurrency } from "@/lib/market/types";
import { TradeChain } from "@/components/options/trade-chain";
import { PRESETS, analyse, buildPreset, greeks, payoffAtExpiry, payoffToday, price, strikesAround, type Leg, type LegSide, type OptionType, type PresetId } from "@/lib/options";

const GROUPS: AssetClass[] = ["index", "equity_in", "equity_us", "crypto"];
const EXPIRIES = [7, 14, 30, 60, 90];
const DEFAULT_VOL: Record<string, number> = { index: 15, equity_in: 28, equity_us: 28, crypto: 60 };

interface LegState {
  id: number;
  type: OptionType;
  side: LegSide;
  strike: number;
  qty: number;
}

let nextId = 1;
const fromPreset = (id: PresetId, spot: number, years: number, rate: number, vol: number): LegState[] =>
  buildPreset(id, spot, years, rate, vol).map((l) => ({ id: nextId++, type: l.type, side: l.side, strike: l.strike, qty: l.qty }));

function PayoffChart({ legs, spot, years, rate, vol, ariaLabel, labels }: { legs: Leg[]; spot: number; years: number; rate: number; vol: number; ariaLabel: string; labels: { expiry: string; today: string } }) {
  const W = 640;
  const H = 220;
  const pad = { l: 8, r: 8, t: 10, b: 18 };
  const N = 120;
  const xs = Array.from({ length: N + 1 }, (_, i) => spot * (0.8 + (0.4 * i) / N));
  const expiry = xs.map((x) => payoffAtExpiry(legs, x));
  const today = xs.map((x) => payoffToday(legs, x, years, rate, vol));
  const all = [...expiry, ...today, 0];
  const lo = Math.min(...all);
  const hi = Math.max(...all);
  const span = hi - lo || 1;
  const X = (i: number) => pad.l + (i * (W - pad.l - pad.r)) / N;
  const Y = (v: number) => pad.t + (1 - (v - lo) / span) * (H - pad.t - pad.b);
  const path = (vals: number[]) => vals.map((v, i) => `${i === 0 ? "M" : "L"}${X(i).toFixed(1)},${Y(v).toFixed(1)}`).join(" ");
  const spotX = X(N / 2);
  return (
    <div>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={ariaLabel} className="h-56 w-full" preserveAspectRatio="none" data-testid="payoff-chart">
        <line x1={pad.l} x2={W - pad.r} y1={Y(0)} y2={Y(0)} stroke="var(--line)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <line x1={spotX} x2={spotX} y1={pad.t} y2={H - pad.b} stroke="var(--muted)" strokeDasharray="3 4" strokeWidth="1" vectorEffect="non-scaling-stroke" />
        <path d={path(today)} fill="none" stroke="var(--accent)" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" />
        <path d={path(expiry)} fill="none" stroke="var(--text)" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <div className="mt-1 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12px] text-muted">
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block h-0.5 w-6 bg-ink" />
          {labels.expiry}
        </span>
        <span className="flex items-center gap-1.5">
          <span aria-hidden="true" className="inline-block w-6 border-t-2 border-dashed border-accent" />
          {labels.today}
        </span>
      </div>
    </div>
  );
}

export function OptionsExplorer({ currency }: { currency: WalletCurrency }) {
  const t = useT();
  const [symbol, setSymbol] = useState(currency === "INR" ? "INDEX:NIFTY50" : "INDEX:SPX");
  const [days, setDays] = useState(30);
  const [vol, setVol] = useState(DEFAULT_VOL.index);
  const [rate, setRate] = useState(currency === "INR" ? 6.5 : 4.5);
  const [tab, setTab] = useState<"chain" | "strategy" | "trade">("chain");
  const [legs, setLegs] = useState<LegState[] | null>(null);

  const inst = getInstrument(symbol)!;
  const state = usePolled<{ quotes: Record<string, Quote> }>(`/api/quotes?symbols=${encodeURIComponent(symbol)}`, 30_000);
  const spot = state.data?.quotes[symbol]?.price ?? null;
  const years = days / 365;
  const dec = spot !== null && spot < 10 ? 4 : 2;
  const fmt = (v: number) => formatPrice(v, dec);

  const strikes = useMemo(() => (spot ? strikesAround(spot, 10) : []), [spot]);
  const atm = strikes.length ? strikes.reduce((b, k) => (Math.abs(k - (spot ?? 0)) < Math.abs(b - (spot ?? 0)) ? k : b), strikes[0]) : 0;
  const inputs = (strike: number) => ({ spot: spot ?? 0, strike, years, rate: rate / 100, vol: vol / 100 });

  const chain = useMemo(
    () =>
      strikes.map((k) => ({
        k,
        call: { p: price("call", inputs(k)), g: greeks("call", inputs(k)) },
        put: { p: price("put", inputs(k)), g: greeks("put", inputs(k)) },
      })),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [strikes, spot, years, rate, vol],
  );

  // Legs are stored without prices; the premium is always the model price under the current inputs.
  const priced: Leg[] = useMemo(
    () => (spot && legs ? legs.map((l) => ({ type: l.type, side: l.side, strike: l.strike, qty: l.qty, premium: price(l.type, inputs(l.strike)) })) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [legs, spot, years, rate, vol],
  );
  const result = useMemo(() => analyse(priced), [priced]);

  function changeUnderlying(next: string) {
    const i = getInstrument(next);
    setSymbol(next);
    setLegs(null);
    if (i) setVol(DEFAULT_VOL[i.class] ?? 25);
  }
  const num = (v: string, lo: number, hi: number, fallback: number) => {
    const n = Number(v);
    return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : fallback;
  };
  const hasShort = priced.some((l) => l.side === "sell");
  const updateLeg = (id: number, patch: Partial<LegState>) => setLegs((cur) => (cur ?? []).map((l) => (l.id === id ? { ...l, ...patch } : l)));

  const field = "h-10 rounded-md border border-line bg-panel px-2 text-sm text-ink";
  const label = "flex flex-col gap-1 text-[12px] text-muted";
  const tabBtn = (active: boolean) => cn("h-10 rounded-md border px-4 text-sm", active ? "border-accent bg-raised font-medium" : "border-line text-muted hover:bg-raised");

  return (
    <div className="mx-auto flex min-h-dvh max-w-5xl flex-col px-3 pb-12 sm:px-5">
      <header className="flex items-center gap-3 py-3">
        <Link href="/app" className="rounded-md border border-line px-3 py-1.5 text-sm text-muted hover:text-ink">
          ← {t("opt.back")}
        </Link>
        <div className="ml-auto flex items-center gap-1.5">
          <LocaleToggle />
          <ThemeToggle />
        </div>
      </header>

      <h1 className="text-2xl font-semibold tracking-tight">{t("opt.title")}</h1>
      <p className="mt-2 rounded-md border border-amber/60 bg-panel px-3 py-2 text-[13px] leading-snug">{t("opt.warn")}</p>

      <div className="mt-4 flex gap-2" role="group">
        {(["chain", "strategy", "trade"] as const).map((k) => (
          <button key={k} type="button" aria-pressed={tab === k} onClick={() => setTab(k)} className={tabBtn(tab === k)} data-testid={`tab-${k}`}>
            {t(k === "chain" ? "opt.tab.chain" : k === "strategy" ? "opt.tab.strategy" : "opt.tab.trade")}
          </button>
        ))}
      </div>

      {tab !== "trade" && (
        <>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className={cn(label, "col-span-2 sm:col-span-1")}>
            {t("opt.underlying")}
            <select value={symbol} onChange={(e) => changeUnderlying(e.target.value)} className={field} data-testid="opt-underlying">
              {GROUPS.map((g) => (
                <optgroup key={g} label={t(`opt.group.${g}` as MsgKey)}>
                  {INSTRUMENTS.filter((i) => i.class === g && (g !== "crypto" || ["BTC/USD", "ETH/USD", "SOL/USD"].includes(i.ticker))).map((i) => (
                    <option key={i.symbol} value={i.symbol}>
                      {i.ticker}
                    </option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>
          <label className={label}>
            {t("opt.expiry")}
            <select
              value={days}
              onChange={(e) => setDays(Number(e.target.value))}
              className={field}
              data-testid="opt-days"
            >
              {EXPIRIES.map((d) => (
                <option key={d} value={d}>
                  {t("opt.days", { n: d })}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t("opt.vol")}
            <input type="number" inputMode="decimal" min={1} max={300} step={1} value={vol} onChange={(e) => setVol(num(e.target.value, 1, 300, vol))} className={cn(field, "num")} data-testid="opt-vol" />
          </label>
          <label className={label}>
            {t("opt.rate")}
            <input type="number" inputMode="decimal" min={0} max={20} step={0.25} value={rate} onChange={(e) => setRate(num(e.target.value, 0, 20, rate))} className={cn(field, "num")} data-testid="opt-rate" />
          </label>
        </div>

        <p className="num mt-3 text-sm" data-testid="opt-spot">
          <span className="text-muted">{t("opt.spot")}: </span>
          {spot === null ? t("opt.loading") : <strong>{fmt(spot)}</strong>} <span className="text-faint">({inst.name})</span>
        </p>
        </>
      )}

      {tab === "trade" && <TradeChain currency={currency} />}

      {tab === "chain" && (
        <section className="mt-4" aria-label={t("opt.tab.chain")}>
          <div className="overflow-x-auto rounded-lg border border-line bg-panel">
            <table className="w-full text-sm" data-testid="chain">
              <thead>
                <tr className="text-[11px] text-muted">
                  <th colSpan={3} className="border-b border-line px-2 py-1.5 text-center font-semibold text-up">
                    {t("opt.calls")}
                  </th>
                  <th className="border-b border-line" />
                  <th colSpan={3} className="border-b border-line px-2 py-1.5 text-center font-semibold text-down">
                    {t("opt.puts")}
                  </th>
                </tr>
                <tr className="border-b border-line text-[11px] text-muted">
                  <th className="hidden px-2 py-1.5 text-right font-medium sm:table-cell">{t("opt.theta")}</th>
                  <th className="hidden px-2 py-1.5 text-right font-medium sm:table-cell">{t("opt.delta")}</th>
                  <th className="px-2 py-1.5 text-right font-medium">{t("opt.price")}</th>
                  <th className="px-2 py-1.5 text-center font-semibold">{t("opt.strike")}</th>
                  <th className="px-2 py-1.5 text-right font-medium">{t("opt.price")}</th>
                  <th className="hidden px-2 py-1.5 text-right font-medium sm:table-cell">{t("opt.delta")}</th>
                  <th className="hidden px-2 py-1.5 text-right font-medium sm:table-cell">{t("opt.theta")}</th>
                </tr>
              </thead>
              <tbody>
                {chain.map((r) => (
                  <tr key={r.k} className={cn("border-b border-line/60 last:border-b-0", r.k === atm && "font-semibold")} data-testid="chain-row">
                    <td className={cn("num hidden px-2 py-1.5 text-right text-muted sm:table-cell", spot !== null && r.k < spot && "bg-up-bg")}>{r.call.g.theta.toFixed(2)}</td>
                    <td className={cn("num hidden px-2 py-1.5 text-right text-muted sm:table-cell", spot !== null && r.k < spot && "bg-up-bg")}>{r.call.g.delta.toFixed(2)}</td>
                    <td className={cn("num px-2 py-1.5 text-right", spot !== null && r.k < spot && "bg-up-bg")}>{fmt(r.call.p)}</td>
                    <td className={cn("num px-2 py-1.5 text-center", r.k === atm ? "bg-raised" : "")}>{fmt(r.k)}</td>
                    <td className={cn("num px-2 py-1.5 text-right", spot !== null && r.k > spot && "bg-down-bg")}>{fmt(r.put.p)}</td>
                    <td className={cn("num hidden px-2 py-1.5 text-right text-muted sm:table-cell", spot !== null && r.k > spot && "bg-down-bg")}>{r.put.g.delta.toFixed(2)}</td>
                    <td className={cn("num hidden px-2 py-1.5 text-right text-muted sm:table-cell", spot !== null && r.k > spot && "bg-down-bg")}>{r.put.g.theta.toFixed(2)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-[12px] leading-snug text-muted">{t("opt.chain.note")}</p>
        </section>
      )}

      {tab === "strategy" && (
        <section className="mt-4 flex flex-col gap-5" aria-label={t("opt.tab.strategy")}>
          <label className={cn(label, "max-w-xs")}>
            {t("opt.preset")}
            <select
              value=""
              onChange={(e) => {
                if (!spot) return;
                const v = e.target.value;
                setLegs(v === "empty" ? [] : fromPreset(v as PresetId, spot, years, rate / 100, vol / 100));
              }}
              className={field}
              data-testid="opt-preset"
            >
              <option value="" disabled>
                {t("opt.preset.pick")}
              </option>
              <option value="empty">{t("opt.preset.empty")}</option>
              {PRESETS.map((p) => (
                <option key={p} value={p}>
                  {t(`opt.preset.${p}` as MsgKey)}
                </option>
              ))}
            </select>
          </label>

          {legs && legs.length > 0 && (
            <ul className="flex flex-col gap-2" data-testid="legs">
              {legs.map((l, i) => {
                const prem = spot ? price(l.type, inputs(l.strike)) : 0;
                return (
                  <li key={l.id} className="grid grid-cols-[1fr_1fr] items-end gap-2 rounded-lg border border-line bg-panel p-3 sm:grid-cols-[repeat(5,1fr)_auto]" data-testid="leg">
                    <label className={label}>
                      {t("opt.leg.side")}
                      <select value={l.side} onChange={(e) => updateLeg(l.id, { side: e.target.value as LegSide })} className={field}>
                        <option value="buy">{t("opt.buy")}</option>
                        <option value="sell">{t("opt.sell")}</option>
                      </select>
                    </label>
                    <label className={label}>
                      {t("opt.leg.type")}
                      <select value={l.type} onChange={(e) => updateLeg(l.id, { type: e.target.value as OptionType })} className={field}>
                        <option value="call">{t("opt.call")}</option>
                        <option value="put">{t("opt.put")}</option>
                      </select>
                    </label>
                    <label className={label}>
                      {t("opt.leg.strike")}
                      <select value={l.strike} onChange={(e) => updateLeg(l.id, { strike: Number(e.target.value) })} className={cn(field, "num")}>
                        {[...new Set([...strikes, l.strike])].sort((a, b) => a - b).map((k) => (
                          <option key={k} value={k}>
                            {fmt(k)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className={label}>
                      {t("opt.leg.qty")}
                      <input type="number" min={1} max={1000} step={1} value={l.qty} onChange={(e) => updateLeg(l.id, { qty: Math.round(num(e.target.value, 1, 1000, l.qty)) })} className={cn(field, "num")} />
                    </label>
                    <div className={label}>
                      {t("opt.leg.premium")}
                      <span className="num flex h-10 items-center text-sm text-ink">{fmt(prem)}</span>
                    </div>
                    <button type="button" onClick={() => setLegs((cur) => (cur ?? []).filter((x) => x.id !== l.id))} aria-label={t("opt.leg.remove", { n: i + 1 })} className="col-span-2 h-10 rounded-md border border-line px-3 text-sm text-muted hover:bg-raised hover:text-ink sm:col-span-1">
                      ✕
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          <div>
            <button
              type="button"
              disabled={!spot}
              onClick={() => spot && setLegs((cur) => [...(cur ?? []), { id: nextId++, type: "call", side: "buy", strike: atm, qty: 1 }])}
              className="h-10 rounded-md border border-line px-4 text-sm hover:bg-raised disabled:opacity-50"
              data-testid="add-leg"
            >
              + {t("opt.leg.add")}
            </button>
          </div>

          {priced.length === 0 ? (
            <p className="text-sm text-muted">{t("opt.res.empty")}</p>
          ) : (
            <>
              {hasShort && <p role="note" className="rounded-md border border-down/60 px-3 py-2 text-[13px] leading-snug">{t("opt.short.warn")}</p>}
              <dl className="grid grid-cols-2 gap-2 md:grid-cols-4" data-testid="result">
                <div className="rounded-md border border-line bg-panel px-3 py-2">
                  <dt className="text-[11px] text-muted">{t(result.netDebit >= 0 ? "opt.res.cost" : "opt.res.credit")}</dt>
                  <dd className="num mt-0.5 text-[15px] font-medium">{fmt(Math.abs(result.netDebit))}</dd>
                </div>
                <div className="rounded-md border border-line bg-panel px-3 py-2">
                  <dt className="text-[11px] text-muted">{t("opt.res.maxProfit")}</dt>
                  <dd className="num mt-0.5 text-[15px] font-medium text-up" data-testid="max-profit">{result.maxProfit === null ? t("opt.res.unlimited") : fmt(result.maxProfit)}</dd>
                </div>
                <div className="rounded-md border border-line bg-panel px-3 py-2">
                  <dt className="text-[11px] text-muted">{t("opt.res.maxLoss")}</dt>
                  <dd className="num mt-0.5 text-[15px] font-medium text-down" data-testid="max-loss">{result.maxLoss === null ? t("opt.res.unlimited") : fmt(result.maxLoss)}</dd>
                </div>
                <div className="rounded-md border border-line bg-panel px-3 py-2">
                  <dt className="text-[11px] text-muted">{t("opt.res.breakeven")}</dt>
                  <dd className="num mt-0.5 text-[15px] font-medium" data-testid="breakevens">{result.breakevens.length ? result.breakevens.map(fmt).join(" · ") : t("opt.res.none")}</dd>
                </div>
              </dl>
              <section aria-label={t("opt.chart.title")}>
                <h2 className="mb-2 text-sm font-semibold">{t("opt.chart.title")}</h2>
                {spot && (
                  <PayoffChart
                    legs={priced}
                    spot={spot}
                    years={years}
                    rate={rate / 100}
                    vol={vol / 100}
                    ariaLabel={t("opt.chart.aria", {
                      best: result.maxProfit === null ? t("opt.res.unlimited") : fmt(result.maxProfit),
                      worst: result.maxLoss === null ? t("opt.res.unlimited") : fmt(result.maxLoss),
                    })}
                    labels={{ expiry: t("opt.chart.expiry"), today: t("opt.chart.today") }}
                  />
                )}
              </section>
            </>
          )}
        </section>
      )}
    </div>
  );
}
