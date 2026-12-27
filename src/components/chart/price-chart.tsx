"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useT, type MsgKey } from "@/lib/i18n";
import { cn } from "@/lib/cn";
import { noLiveFeed } from "@/lib/market/feeds";
import { getInstrument } from "@/lib/market/instruments";
import type { Candle, DataSource, Interval } from "@/lib/market/types";
import { ChartController, DRAWING_COLORS, type Legend } from "./controller";
import { TOOL_ICON, icons } from "./icons";
import { getLayoutSnapshot, getServerLayout, subscribeLayout, updateLayout } from "./layout-store";
import { IndicatorDialog } from "./indicator-dialog";
import {
  CHART_TYPES,
  DRAWING_KINDS,
  INTERVALS,
  MAX_DRAWINGS_PER_SYMBOL,
  SCALE_MODES,
  type ChartType,
  type Drawing,
  type DrawingKind,
  type Layout,
  type ScaleMode,
} from "./model";

const INTERVAL_LABEL: Record<Interval, string> = { "1m": "1m", "5m": "5m", "15m": "15m", "30m": "30m", "1h": "1h", "4h": "4h", "1d": "1D", "1w": "1W" };
const TYPE_KEY: Record<ChartType, MsgKey> = {
  candles: "chart.type.candles",
  hollow: "chart.type.hollow",
  heikin: "chart.type.heikin",
  bars: "chart.type.bars",
  line: "chart.type.line",
  area: "chart.type.area",
  baseline: "chart.type.baseline",
};
const TOOL_KEY: Record<DrawingKind, MsgKey> = {
  trend: "chart.tool.trend",
  ray: "chart.tool.ray",
  hline: "chart.tool.hline",
  vline: "chart.tool.vline",
  rect: "chart.tool.rect",
  fib: "chart.tool.fib",
  text: "chart.tool.text",
  measure: "chart.tool.measure",
};
const SCALE_KEY: Record<ScaleMode, MsgKey> = { normal: "chart.scale.normal", log: "chart.scale.log", percent: "chart.scale.percent" };

const POLL_MS = 30_000;

interface Meta {
  source: DataSource;
  delayMin: number;
  asOf: number;
}

const btn =
  "inline-flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-[13px] text-muted transition-colors hover:bg-raised hover:text-ink focus-visible:outline-accent disabled:opacity-40";
const btnOn = "bg-raised text-ink";

function fmt(n: number, d: number) {
  return n.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
}
function compact(n: number) {
  return Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 2 }).format(n);
}

export function PriceChart({
  symbol,
  name,
  decimals,
  timeZone,
  defaultInterval = "1d",
  className,
}: {
  symbol: string;
  name: string;
  decimals: number;
  timeZone: string;
  defaultInterval?: Interval;
  className?: string;
}) {
  const t = useT();
  const hostRef = useRef<HTMLDivElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const ctrl = useRef<ChartController | null>(null);

  const layout = useSyncExternalStore(subscribeLayout, getLayoutSnapshot, getServerLayout);
  const [ready, setReady] = useState(false);
  const [interval, setIntervalState] = useState<Interval>(defaultInterval);
  const [result, setResult] = useState<{ key: string; candles: Candle[]; meta: Meta } | null>(null);
  const [failedKey, setFailedKey] = useState<string | null>(null);
  const [legend, setLegend] = useState<Legend | null>(null);
  const [tool, setTool] = useState<DrawingKind | null>(null);
  const [selected, setSelected] = useState<string | null>(null);
  const [dialog, setDialog] = useState(false);
  const [styleMenu, setStyleMenu] = useState(false);
  const [dark, setDark] = useState(true);
  const [fullscreen, setFullscreen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const drawings = useMemo(() => layout.drawings[symbol] ?? [], [layout.drawings, symbol]);
  const patch = useCallback((p: Partial<Layout>) => updateLayout((l) => ({ ...l, ...p })), []);
  const setDrawings = useCallback(
    (list: Drawing[]) => updateLayout((l) => ({ ...l, drawings: { ...l.drawings, [symbol]: list.slice(0, MAX_DRAWINGS_PER_SYMBOL) } })),
    [symbol],
  );
  const chartInst = useMemo(() => getInstrument(symbol), [symbol]);
  const dataKey = `${symbol}|${interval}`;
  const candles = result?.key === dataKey ? result.candles : null;
  const meta = result?.key === dataKey ? result.meta : null;
  const status: "loading" | "ok" | "error" | "stale" = candles ? (failedKey === dataKey ? "stale" : "ok") : failedKey === dataKey ? "error" : "loading";

  // ---- controller lifecycle
  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const c = new ChartController(host, {
      onLegend: setLegend,
      onDrawingsChange: (list) => setDrawings(list),
      onSelect: setSelected,
      onToolDone: () => setTool(null),
    });
    ctrl.current = c;
    setDark(document.documentElement.dataset.theme !== "light");
    setReady(true);
    const mo = new MutationObserver(() => {
      c.setTheme();
      setDark(document.documentElement.dataset.theme !== "light");
    });
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
    return () => {
      mo.disconnect();
      c.destroy();
      ctrl.current = null;
      setReady(false);
    };
    // The controller is created once; its callbacks only use stable setters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ---- layout -> chart
  useEffect(() => {
    if (ready) ctrl.current?.setChartType(layout.chartType);
  }, [ready, layout.chartType]);
  useEffect(() => {
    if (ready) ctrl.current?.setScale(layout.scale);
  }, [ready, layout.scale]);
  useEffect(() => {
    if (ready) ctrl.current?.setShowVolume(layout.showVolume);
  }, [ready, layout.showVolume]);
  useEffect(() => {
    if (ready) ctrl.current?.setShowPatterns(layout.showPatterns);
  }, [ready, layout.showPatterns]);
  useEffect(() => {
    if (ready) ctrl.current?.setMagnet(layout.magnet);
  }, [ready, layout.magnet]);
  useEffect(() => {
    if (ready) ctrl.current?.setIndicators(layout.indicators);
  }, [ready, layout.indicators]);
  useEffect(() => {
    if (ready) ctrl.current?.setDrawings(drawings);
  }, [ready, drawings]);
  useEffect(() => {
    ctrl.current?.setTool(tool);
  }, [tool, ready]);

  // ---- data: fetch now, then poll while the tab is visible
  useEffect(() => {
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const ac = new AbortController();

    async function load(first: boolean) {
      if (!first && document.visibilityState !== "visible") {
        timer = setTimeout(() => load(false), POLL_MS);
        return;
      }
      try {
        const res = await fetch(`/api/candles?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=400`, { signal: ac.signal });
        if (!res.ok) throw new Error(String(res.status));
        const body = (await res.json()) as { candles: Candle[]; source: DataSource; delayMin: number; asOf: number };
        if (cancelled) return;
        setResult({ key: `${symbol}|${interval}`, candles: body.candles, meta: { source: body.source, delayMin: body.delayMin, asOf: body.asOf } });
        setFailedKey(null);
      } catch {
        if (cancelled || ac.signal.aborted) return;
        setFailedKey(`${symbol}|${interval}`);
      }
      if (!cancelled) timer = setTimeout(() => load(false), POLL_MS);
    }
    void load(true);
    return () => {
      cancelled = true;
      ac.abort();
      if (timer) clearTimeout(timer);
    };
  }, [symbol, interval, reloadKey]);

  useEffect(() => {
    if (ready && candles) ctrl.current?.setData(candles, { interval, decimals, timeZone });
  }, [ready, candles, interval, decimals, timeZone]);

  // ---- full screen
  useEffect(() => {
    const onChange = () => setFullscreen(document.fullscreenElement === rootRef.current);
    document.addEventListener("fullscreenchange", onChange);
    return () => document.removeEventListener("fullscreenchange", onChange);
  }, []);
  const toggleFullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void rootRef.current?.requestFullscreen?.();
  };

  const screenshot = () => {
    const canvas = ctrl.current?.screenshot();
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${symbol.replace(/[^A-Za-z0-9]+/g, "-")}-${interval}.png`;
      a.click();
      URL.revokeObjectURL(url);
    });
  };

  const selectedDrawing = drawings.find((d) => d.id === selected) ?? null;
  const palette = DRAWING_COLORS[dark ? "dark" : "light"];
  const barLabel = `${INTERVAL_LABEL[interval]}`;
  const up = legend ? legend.change >= 0 : true;

  return (
    <div ref={rootRef} className={cn("flex min-h-0 flex-col bg-panel", fullscreen && "h-dvh w-dvw", className)}>
      {/* ---- top toolbar */}
      <div className="flex items-center gap-1 overflow-x-auto border-b border-line px-2 py-1.5" role="toolbar" aria-label={t("chart.timeframe")}>
        <div className="flex items-center gap-0.5" role="group" aria-label={t("chart.timeframe")}>
          {INTERVALS.map((iv) => (
            <button key={iv} type="button" onClick={() => setIntervalState(iv)} aria-pressed={interval === iv} className={cn(btn, "num", interval === iv && btnOn)}>
              {INTERVAL_LABEL[iv]}
            </button>
          ))}
        </div>
        <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />

        <div className="relative">
          <button type="button" onClick={() => setStyleMenu((v) => !v)} aria-haspopup="menu" aria-expanded={styleMenu} aria-label={t("chart.type")} title={t("chart.type")} className={cn(btn, "gap-1.5", styleMenu && btnOn)}>
            {icons.candles}
            <span className="hidden sm:inline">{t(TYPE_KEY[layout.chartType])}</span>
          </button>
          {styleMenu && (
            <>
              <button type="button" aria-label={t("common.close")} className="fixed inset-0 z-20 cursor-default" onClick={() => setStyleMenu(false)} />
              <ul role="menu" className="absolute left-0 top-full z-30 mt-1 w-44 rounded-md border border-line bg-panel p-1 shadow-[var(--shadow)]">
                {CHART_TYPES.map((ct) => (
                  <li key={ct} role="none">
                    <button
                      type="button"
                      role="menuitemradio"
                      aria-checked={layout.chartType === ct}
                      onClick={() => {
                        patch({ chartType: ct });
                        setStyleMenu(false);
                      }}
                      className={cn("flex h-9 w-full items-center rounded px-2.5 text-left text-sm hover:bg-raised", layout.chartType === ct && "bg-raised font-medium")}
                    >
                      {t(TYPE_KEY[ct])}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>

        <button type="button" onClick={() => setDialog(true)} className={cn(btn, "gap-1.5")} title={t("chart.indicators")}>
          {icons.indicators}
          <span className="hidden sm:inline">{t("chart.indicators")}</span>
          {layout.indicators.length > 0 && <span className="num rounded bg-raised px-1 text-[11px] text-ink">{layout.indicators.length}</span>}
        </button>

        <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
        <div className="flex items-center gap-0.5" role="group" aria-label={t("chart.scale.label")}>
          {SCALE_MODES.map((m) => (
            <button key={m} type="button" onClick={() => patch({ scale: m })} aria-pressed={layout.scale === m} className={cn(btn, layout.scale === m && btnOn)}>
              {t(SCALE_KEY[m])}
            </button>
          ))}
        </div>
        <button type="button" onClick={() => patch({ showVolume: !layout.showVolume })} aria-pressed={layout.showVolume} className={cn(btn, layout.showVolume && btnOn)}>
          {t("chart.volume")}
        </button>
        <button type="button" onClick={() => patch({ showPatterns: !layout.showPatterns })} aria-pressed={layout.showPatterns} title={t("chart.patterns.hint")} className={cn(btn, layout.showPatterns && btnOn)}>
          {t("chart.patterns")}
        </button>

        <div className="ml-auto flex items-center gap-0.5">
          <button type="button" onClick={() => ctrl.current?.fit()} className={btn} aria-label={t("chart.fit")} title={t("chart.fit")}>
            {icons.fit}
          </button>
          <button type="button" onClick={screenshot} className={btn} aria-label={t("chart.screenshot")} title={t("chart.screenshot")}>
            {icons.camera}
          </button>
          <button type="button" onClick={toggleFullscreen} className={btn} aria-label={fullscreen ? t("chart.exitFullscreen") : t("chart.fullscreen")} title={fullscreen ? t("chart.exitFullscreen") : t("chart.fullscreen")}>
            {fullscreen ? icons.shrink : icons.expand}
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col md:flex-row">
        {/* ---- drawing tools */}
        <div
          className="flex shrink-0 items-center gap-0.5 overflow-x-auto border-b border-line px-2 py-1 md:w-11 md:flex-col md:overflow-y-auto md:border-b-0 md:border-r md:px-1 md:py-2"
          role="toolbar"
          aria-label={t("chart.tools")}
          aria-orientation="vertical"
        >
          <button type="button" onClick={() => { setTool(null); ctrl.current?.cancel(); }} aria-pressed={tool === null} title={t("chart.tool.cursor")} aria-label={t("chart.tool.cursor")} className={cn(btn, tool === null && btnOn)}>
            {icons.cursor}
          </button>
          {DRAWING_KINDS.map((k) => (
            <button key={k} type="button" onClick={() => setTool(tool === k ? null : k)} aria-pressed={tool === k} title={t(TOOL_KEY[k])} aria-label={t(TOOL_KEY[k])} className={cn(btn, tool === k && "bg-accent text-accent-ink hover:bg-accent hover:text-accent-ink")}>
              {TOOL_ICON[k]}
            </button>
          ))}
          <span className="mx-1 h-5 w-px shrink-0 bg-line md:my-1 md:h-px md:w-5" aria-hidden="true" />
          <button type="button" onClick={() => patch({ magnet: !layout.magnet })} aria-pressed={layout.magnet} title={t("chart.magnet")} aria-label={t("chart.magnet")} className={cn(btn, layout.magnet && btnOn)}>
            {icons.magnet}
          </button>
          <button
            type="button"
            onClick={() => {
              setSelected(null);
              setDrawings([]);
            }}
            disabled={drawings.length === 0}
            title={t("chart.drawing.clear")}
            aria-label={t("chart.drawing.clear")}
            className={btn}
          >
            {icons.trash}
          </button>
        </div>

        {/* ---- chart */}
        <div className="relative min-h-[320px] min-w-0 flex-1">
          <div ref={hostRef} className="absolute inset-0 touch-pan-y" data-testid="chart-host" />

          {/* legend */}
          <div className="pointer-events-none absolute left-2 top-1.5 z-10 flex max-w-[calc(100%-7rem)] flex-col gap-0.5 text-[12px] leading-5">
            <div className="flex flex-wrap items-center gap-x-2.5">
              <span className="pointer-events-auto font-medium text-ink">{name}</span>
              <span className="num text-muted">{barLabel}</span>
              {legend && (
                <span className="num flex flex-wrap items-center gap-x-2 text-muted">
                  <span>{t("chart.legend.o")} <b className="font-medium text-ink">{fmt(legend.open, decimals)}</b></span>
                  <span>{t("chart.legend.h")} <b className="font-medium text-ink">{fmt(legend.high, decimals)}</b></span>
                  <span>{t("chart.legend.l")} <b className="font-medium text-ink">{fmt(legend.low, decimals)}</b></span>
                  <span>{t("chart.legend.c")} <b className="font-medium text-ink">{fmt(legend.close, decimals)}</b></span>
                  <span className={up ? "text-up" : "text-down"}>
                    {up ? "▲" : "▼"} {legend.change >= 0 ? "+" : ""}
                    {fmt(legend.change, decimals)}
                    {legend.changePct !== null && ` (${legend.changePct >= 0 ? "+" : ""}${legend.changePct.toFixed(2)}%)`}
                  </span>
                  {legend.volume > 0 && (
                    <span>{t("chart.legend.vol")} <b className="font-medium text-ink">{compact(legend.volume)}</b></span>
                  )}
                </span>
              )}
            </div>
            {legend && legend.patterns.length > 0 && (
              <div className="pointer-events-auto flex flex-wrap items-center gap-x-2 text-muted" data-testid="pattern-legend">
                {legend.patterns.map((p) => (
                  <a
                    key={p.id}
                    href={`/learn/candlesticks/${p.id.replaceAll("_", "-")}`}
                    target="_blank"
                    rel="noopener"
                    className={cn("inline-flex items-center gap-1 hover:underline", p.bias === "bullish" ? "text-up" : p.bias === "bearish" ? "text-down" : "text-muted")}
                  >
                    <span aria-hidden="true">{p.bias === "bullish" ? "▲" : p.bias === "bearish" ? "▼" : "◆"}</span>
                    {p.name}
                  </a>
                ))}
              </div>
            )}
            {legend?.indicators.map((ind) => (
              <div key={ind.uid} className="pointer-events-auto flex flex-wrap items-center gap-x-2 text-muted">
                <span className="text-ink">{ind.title}</span>
                {ind.values.map((v) => (
                  <span key={v.label} className="num inline-flex items-center gap-1">
                    <span className="inline-block h-2 w-2 rounded-sm" style={{ background: v.color }} aria-hidden="true" />
                    <span className="sr-only">{v.label}</span>
                    {v.text}
                  </span>
                ))}
                <button type="button" onClick={() => updateLayout((l) => ({ ...l, indicators: l.indicators.filter((i) => i.uid !== ind.uid) }))} aria-label={`${t("chart.indicators.remove")} ${ind.title}`} className="grid h-5 w-5 place-items-center rounded text-faint hover:bg-raised hover:text-ink">
                  {icons.close}
                </button>
              </div>
            ))}
          </div>

          {/* data badge */}
          {meta && (
            <div className="pointer-events-none absolute right-16 top-1.5 z-10">
              <span className="num rounded border border-amber/60 bg-panel/90 px-1.5 py-0.5 text-[11px] font-medium text-amber">
                {meta.source === "demo" ? t(chartInst && noLiveFeed(chartInst) ? "chart.badge.demo.nofeed" : "chart.badge.demo") : t("chart.badge.delayed", { n: meta.delayMin })}
              </span>
            </div>
          )}

          {/* status */}
          {status !== "ok" && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center">
              <div className="rounded-md border border-line bg-panel/95 px-4 py-3 text-sm text-muted" role="status">
                {status === "loading" ? t("chart.status.loading") : status === "error" ? (
                  <span className="pointer-events-auto flex items-center gap-3">
                    {t("chart.status.error")}
                    <button type="button" className="text-accent underline-offset-4 hover:underline" onClick={() => { setFailedKey(null); setReloadKey((k) => k + 1); }}>
                      {t("common.retry")}
                    </button>
                  </span>
                ) : t("chart.status.stale")}
              </div>
            </div>
          )}
          {status === "ok" && candles?.length === 0 && (
            <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center text-sm text-muted">{t("chart.status.empty")}</div>
          )}

          {/* drawing hint */}
          {tool && (
            <div className="pointer-events-none absolute bottom-10 left-1/2 z-10 -translate-x-1/2 rounded-md border border-line bg-panel/95 px-3 py-1.5 text-xs text-muted">
              {tool === "hline" || tool === "vline" || tool === "text" ? t("chart.tool.hint1") : t("chart.tool.hint")}
            </div>
          )}

          {/* selected drawing */}
          {selectedDrawing && (
            <div className="absolute bottom-10 left-1/2 z-20 flex -translate-x-1/2 items-center gap-2 rounded-md border border-line bg-panel px-2 py-1.5 shadow-[var(--shadow)]">
              <div className="flex items-center gap-1" role="group" aria-label={t("chart.drawing.color")}>
                {palette.map((c) => (
                  <button key={c} type="button" onClick={() => ctrl.current?.setDrawingColor(c)} aria-label={`${t("chart.drawing.color")} ${c}`} aria-pressed={selectedDrawing.color.toLowerCase() === c.toLowerCase()} className={cn("h-5 w-5 rounded-full border-2", selectedDrawing.color.toLowerCase() === c.toLowerCase() ? "border-ink" : "border-transparent")} style={{ background: c }} />
                ))}
              </div>
              {selectedDrawing.kind === "text" && (
                <input
                  value={selectedDrawing.text ?? ""}
                  onChange={(e) => ctrl.current?.updateDrawingText(selectedDrawing.id, e.target.value)}
                  aria-label={t("chart.drawing.text")}
                  maxLength={80}
                  className="h-8 w-40 rounded-md border border-line bg-bg px-2 text-sm"
                />
              )}
              <button type="button" onClick={() => ctrl.current?.deleteSelected()} aria-label={t("chart.drawing.delete")} title={t("chart.drawing.delete")} className={cn(btn, "hover:text-down")}>
                {icons.trash}
              </button>
            </div>
          )}
        </div>
      </div>

      <IndicatorDialog
        open={dialog}
        onClose={() => setDialog(false)}
        value={layout.indicators}
        onChange={(indicators) => patch({ indicators })}
        dark={dark}
      />
    </div>
  );
}

