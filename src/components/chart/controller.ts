import {
  AreaSeries,
  BarSeries,
  BaselineSeries,
  CandlestickSeries,
  ColorType,
  CrosshairMode,
  HistogramSeries,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  createChart,
  createSeriesMarkers,
  type IChartApi,
  type ISeriesMarkersPluginApi,
  type ISeriesApi,
  type MouseEventParams,
  type SeriesMarker,
  type SeriesType,
  type Time,
  type UTCTimestamp,
} from "lightweight-charts";
import { INDICATOR_BY_ID, computeIndicator, type IndicatorDef, type Series } from "@/lib/indicators/catalog";
import { detectPatterns, type Bias, type PatternHit, type PatternId } from "@/lib/learn/candles";
import { PATTERN_BY_ID } from "@/lib/learn/patterns";
import { INTERVAL_SECONDS, type Candle, type Interval } from "@/lib/market/types";
import { DrawingsPrimitive, type ChartTheme, type DrawingHost } from "./drawings-primitive";
import { indexToTime, magnetPrice, timeToIndex, type XY } from "./geometry";
import {
  POINTS_NEEDED,
  axisTimeZone,
  heikinAshi,
  newId,
  type ChartType,
  type Drawing,
  type DrawingKind,
  type DrawPoint,
  type IndicatorInstance,
  type ScaleMode,
} from "./model";

// ------------------------------------------------------------------ colours

/**
 * Six indicator colours, checked with the palette validator on both chart surfaces
 * (adjacent colour-blind separation and lightness band). Green and red are left out
 * on purpose: candles already use them.
 */
export const INDICATOR_COLORS = {
  light: ["#257de0", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#6a4ce2"],
  dark: ["#338ced", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef"],
} as const;

export const DRAWING_COLORS = {
  light: ["#1763d1", "#f47230", "#00b894", "#f2a600", "#ee7fac", "#6a4ce2"],
  dark: ["#5aa9ff", "#e76624", "#00a888", "#d28e05", "#e24d8b", "#9887ef"],
} as const;

export type ThemeMode = "light" | "dark";

export function readTheme(): { mode: ThemeMode; theme: ChartTheme & { grid: string } } {
  const root = document.documentElement;
  const css = getComputedStyle(root);
  const v = (name: string, fallback: string) => css.getPropertyValue(name).trim() || fallback;
  return {
    mode: root.dataset.theme === "light" ? "light" : "dark",
    theme: {
      panel: v("--panel", "#151e2e"),
      text: v("--text", "#e8eef8"),
      muted: v("--muted", "#93a3bf"),
      line: v("--line", "#26324a"),
      grid: v("--grid", "rgba(147,163,191,0.08)"),
      up: v("--up", "#2fc48d"),
      down: v("--down", "#f2606c"),
      accent: v("--accent", "#5aa9ff"),
    },
  };
}

export function withAlpha(color: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return color;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${alpha})`;
}

// ------------------------------------------------------------------ public types

export interface LegendValue {
  label: string;
  text: string;
  color: string;
}

export interface LegendIndicator {
  uid: string;
  title: string;
  values: LegendValue[];
}

export interface LegendPattern {
  id: PatternId;
  name: string;
  bias: Bias;
}

export interface Legend {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  change: number;
  changePct: number | null;
  indicators: LegendIndicator[];
  /** Candlestick patterns that end on this bar. Empty unless the Patterns toggle is on. */
  patterns: LegendPattern[];
}

export interface ControllerEvents {
  onLegend: (legend: Legend | null) => void;
  onDrawingsChange: (drawings: Drawing[]) => void;
  onSelect: (id: string | null) => void;
  onToolDone: () => void;
}

export interface DataMeta {
  interval: Interval;
  decimals: number;
  timeZone: string;
}

interface IndicatorRuntime {
  inst: IndicatorInstance;
  def: IndicatorDef;
  series: { key: string; api: ISeriesApi<SeriesType> }[];
  /** Per output: value at each bar time, after any display shift. */
  values: Record<string, Map<number, number>>;
  colors: Record<string, string>;
}

type Gesture =
  | { kind: "create"; startX: number; startY: number; moved: boolean }
  | { kind: "move"; id: string; handle: number | null; orig: DrawPoint[]; startIndex: number; startPrice: number };

const VOLUME_FORMAT_IDS = new Set(["obv", "adl", "force", "chaikinosc"]);
const FAMILY_IDS = new Set(["bb", "keltner", "donchian", "envelope"]);

// ------------------------------------------------------------------ controller

export class ChartController implements DrawingHost {
  private chart: IChartApi;
  private main: ISeriesApi<SeriesType> | null = null;
  private volume: ISeriesApi<"Histogram"> | null = null;
  private primitive: DrawingsPrimitive;
  private runtimes: IndicatorRuntime[] = [];

  private candles: Candle[] = [];
  private display: Candle[] = [];
  private times: number[] = [];
  private timeIndex = new Map<number, number>();
  private meta: DataMeta = { interval: "1d", decimals: 2, timeZone: "UTC" };

  private chartType: ChartType = "candles";
  private scaleMode: ScaleMode = "normal";
  private showVolume = true;
  private showPatterns = false;
  private markers: ISeriesMarkersPluginApi<Time> | null = null;
  private hitCache: { candles: Candle[]; byIndex: Map<number, PatternHit[]> } | null = null;
  private magnet = false;
  private instances: IndicatorInstance[] = [];

  private drawingList: Drawing[] = [];
  private pending: Drawing | null = null;
  private selected: string | null = null;
  private tool: DrawingKind | null = null;
  private color = "#5aa9ff";
  private gesture: Gesture | null = null;
  private claimed = false;

  private mode: ThemeMode = "dark";
  private themeColors: ReturnType<typeof readTheme>["theme"];
  private disposers: (() => void)[] = [];
  private firstFit = true;
  private lastLegendKey = "";

  constructor(
    private container: HTMLElement,
    private events: ControllerEvents,
  ) {
    const t = readTheme();
    this.mode = t.mode;
    this.themeColors = t.theme;
    this.color = DRAWING_COLORS[this.mode][0];
    this.chart = createChart(container, {
      autoSize: true,
      layout: {
        background: { type: ColorType.Solid, color: "transparent" },
        textColor: t.theme.muted,
        fontFamily: "'IBM Plex Sans', system-ui, sans-serif",
        fontSize: 12,
        attributionLogo: false,
        panes: { separatorColor: t.theme.line, separatorHoverColor: withAlpha(t.theme.accent, 0.3), enableResize: true },
      },
      grid: { vertLines: { color: t.theme.grid }, horzLines: { color: t.theme.grid } },
      rightPriceScale: { borderColor: t.theme.line, scaleMargins: { top: 0.08, bottom: 0.22 } },
      timeScale: { borderColor: t.theme.line, timeVisible: true, secondsVisible: false, rightOffset: 6, barSpacing: 8, minBarSpacing: 1.5 },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: { color: withAlpha(t.theme.muted, 0.6), labelBackgroundColor: t.theme.line, style: LineStyle.Dashed },
        horzLine: { color: withAlpha(t.theme.muted, 0.6), labelBackgroundColor: t.theme.line, style: LineStyle.Dashed },
      },
      handleScale: { axisPressedMouseMove: { time: true, price: true } },
    });
    this.primitive = new DrawingsPrimitive(this);
    this.chart.subscribeCrosshairMove((p) => this.onCrosshair(p));
    this.bindPointer();
    this.rebuildMain();
  }

  // ------------------------------------------------------------ DrawingHost

  drawings(): Drawing[] {
    return this.drawingList;
  }
  preview(): Drawing | null {
    return this.pending;
  }
  selectedId(): string | null {
    return this.selected;
  }
  decimals(): number {
    return this.meta.decimals;
  }
  barSeconds(): number {
    return INTERVAL_SECONDS[this.meta.interval];
  }
  theme(): ChartTheme {
    return this.themeColors;
  }
  toXY(point: DrawPoint): XY | null {
    if (!this.main || this.times.length === 0) return null;
    const x = this.chart.timeScale().logicalToCoordinate(timeToIndex(this.times, point.t, this.barSeconds()) as never);
    const y = this.main.priceToCoordinate(point.p);
    return x === null || y === null ? null : { x, y };
  }

  // ------------------------------------------------------------ configuration

  setTheme(): void {
    const t = readTheme();
    this.mode = t.mode;
    this.themeColors = t.theme;
    this.chart.applyOptions({
      layout: {
        textColor: t.theme.muted,
        panes: { separatorColor: t.theme.line, separatorHoverColor: withAlpha(t.theme.accent, 0.3), enableResize: true },
      },
      grid: { vertLines: { color: t.theme.grid }, horzLines: { color: t.theme.grid } },
      rightPriceScale: { borderColor: t.theme.line },
      timeScale: { borderColor: t.theme.line },
      crosshair: {
        vertLine: { color: withAlpha(t.theme.muted, 0.6), labelBackgroundColor: t.theme.line },
        horzLine: { color: withAlpha(t.theme.muted, 0.6), labelBackgroundColor: t.theme.line },
      },
    });
    this.rebuildMain();
    this.rebuildVolume();
    this.rebuildIndicators();
  }

  setData(candles: Candle[], meta: DataMeta): void {
    const sameSeries = meta.interval === this.meta.interval && this.candles.length > 0 && this.candles[0].time === candles[0]?.time;
    this.candles = candles;
    this.meta = meta;
    this.times = candles.map((c) => c.time);
    this.timeIndex = new Map(this.times.map((t, i) => [t, i]));
    this.applyLocalization();
    this.chart.priceScale("right").applyOptions({ mode: this.priceMode() });
    this.rebuildMain();
    this.rebuildVolume();
    this.rebuildIndicators();
    if (!sameSeries || this.firstFit) {
      this.fit();
      this.firstFit = candles.length === 0;
    }
    this.emitLegend(null);
    this.primitive.redraw();
  }

  fit(): void {
    const n = this.candles.length;
    if (n === 0) return;
    this.chart.timeScale().setVisibleLogicalRange({ from: Math.max(-2, n - 110), to: n + 6 });
  }

  setChartType(type: ChartType): void {
    if (type === this.chartType) return;
    this.chartType = type;
    this.rebuildMain();
    this.emitLegend(null);
  }

  setScale(mode: ScaleMode): void {
    this.scaleMode = mode;
    this.chart.priceScale("right").applyOptions({ mode: this.priceMode() });
  }

  setShowVolume(show: boolean): void {
    this.showVolume = show;
    this.rebuildVolume();
  }

  setShowPatterns(on: boolean): void {
    if (on === this.showPatterns) return;
    this.showPatterns = on;
    this.applyMarkers();
    this.lastLegendKey = "";
    this.emitLegend(null);
  }

  setMagnet(on: boolean): void {
    this.magnet = on;
    this.chart.applyOptions({ crosshair: { mode: on ? CrosshairMode.MagnetOHLC : CrosshairMode.Normal } });
  }

  setIndicators(list: IndicatorInstance[]): void {
    this.instances = list;
    this.rebuildIndicators();
    this.emitLegend(null);
  }

  setDrawings(list: Drawing[]): void {
    this.drawingList = list;
    if (this.selected && !list.some((d) => d.id === this.selected)) this.selected = null;
    this.primitive.redraw();
  }

  setTool(tool: DrawingKind | null): void {
    this.tool = tool;
    this.pending = null;
    this.gesture = null;
    if (tool) this.select(null);
    this.container.style.cursor = tool ? "crosshair" : "";
    this.primitive.redraw();
  }

  setDrawingColor(color: string): void {
    this.color = color;
    if (this.selected) this.updateDrawing(this.selected, (d) => ({ ...d, color }));
  }

  updateDrawingText(id: string, text: string): void {
    this.updateDrawing(id, (d) => ({ ...d, text: text.slice(0, 80) }));
  }

  deleteSelected(): void {
    if (!this.selected) return;
    const id = this.selected;
    this.select(null);
    this.commit(this.drawingList.filter((d) => d.id !== id));
  }

  cancel(): void {
    this.pending = null;
    this.gesture = null;
    this.setTool(null);
    this.select(null);
    this.events.onToolDone();
  }

  screenshot(): HTMLCanvasElement {
    return this.chart.takeScreenshot(true, false);
  }

  destroy(): void {
    for (const d of this.disposers) d();
    this.disposers = [];
    this.chart.remove();
  }

  // ------------------------------------------------------------ series

  private priceMode(): PriceScaleMode {
    return this.scaleMode === "log" ? PriceScaleMode.Logarithmic : this.scaleMode === "percent" ? PriceScaleMode.Percentage : PriceScaleMode.Normal;
  }

  private priceFormat() {
    const d = this.meta.decimals;
    return { type: "price" as const, precision: d, minMove: 1 / 10 ** d };
  }

  private rebuildMain(): void {
    this.dropMarkers();
    if (this.main) {
      this.chart.removeSeries(this.main);
      this.main = null;
    }
    const t = this.themeColors;
    const common = { priceFormat: this.priceFormat(), lastValueVisible: true, priceLineVisible: true };
    const type = this.chartType;
    this.display = type === "heikin" ? heikinAshi(this.candles) : this.candles;
    const ohlc = this.display.map((c) => ({ time: c.time as UTCTimestamp, open: c.open, high: c.high, low: c.low, close: c.close }));
    const closes = this.display.map((c) => ({ time: c.time as UTCTimestamp, value: c.close }));

    let series: ISeriesApi<SeriesType>;
    let data: unknown[];
    if (type === "candles" || type === "heikin") {
      series = this.chart.addSeries(CandlestickSeries, {
        ...common,
        upColor: t.up,
        downColor: t.down,
        borderUpColor: t.up,
        borderDownColor: t.down,
        wickUpColor: t.up,
        wickDownColor: t.down,
      }, 0);
      data = ohlc;
    } else if (type === "hollow") {
      series = this.chart.addSeries(CandlestickSeries, {
        ...common,
        upColor: "rgba(0,0,0,0)",
        downColor: t.down,
        borderUpColor: t.up,
        borderDownColor: t.down,
        wickUpColor: t.up,
        wickDownColor: t.down,
      }, 0);
      data = ohlc;
    } else if (type === "bars") {
      series = this.chart.addSeries(BarSeries, { ...common, upColor: t.up, downColor: t.down }, 0);
      data = ohlc;
    } else if (type === "line") {
      series = this.chart.addSeries(LineSeries, { ...common, color: t.accent, lineWidth: 2 }, 0);
      data = closes;
    } else if (type === "area") {
      series = this.chart.addSeries(AreaSeries, {
        ...common,
        lineColor: t.accent,
        topColor: withAlpha(t.accent, 0.3),
        bottomColor: withAlpha(t.accent, 0),
        lineWidth: 2,
      }, 0);
      data = closes;
    } else {
      const base = this.display[0]?.close ?? 0;
      series = this.chart.addSeries(BaselineSeries, {
        ...common,
        baseValue: { type: "price", price: base },
        topLineColor: t.up,
        bottomLineColor: t.down,
        topFillColor1: withAlpha(t.up, 0.28),
        topFillColor2: withAlpha(t.up, 0.04),
        bottomFillColor1: withAlpha(t.down, 0.04),
        bottomFillColor2: withAlpha(t.down, 0.28),
        lineWidth: 2,
      }, 0);
      data = closes;
    }
    series.setData(data as never);
    series.attachPrimitive(this.primitive);
    this.main = series;
    this.chart.priceScale("right").applyOptions({ mode: this.priceMode(), scaleMargins: { top: 0.08, bottom: this.hasVolume() && this.showVolume ? 0.22 : 0.08 } });
    this.applyMarkers();
  }

  // ------------------------------------------------------------ candlestick patterns

  /** Patterns are always found on the real candles, even when Heikin Ashi is displayed. */
  private patternsByIndex(): Map<number, PatternHit[]> {
    if (!this.showPatterns) return new Map();
    if (this.hitCache?.candles !== this.candles) {
      const byIndex = new Map<number, PatternHit[]>();
      for (const hit of detectPatterns(this.candles)) {
        const list = byIndex.get(hit.index);
        if (list) list.push(hit);
        else byIndex.set(hit.index, [hit]);
      }
      this.hitCache = { candles: this.candles, byIndex };
    }
    return this.hitCache.byIndex;
  }

  private dropMarkers(): void {
    try {
      this.markers?.detach();
    } catch {
      /* the series may already be gone */
    }
    this.markers = null;
  }

  /** One arrow per bar and direction. Neutral patterns are listed in the legend but not drawn. */
  private applyMarkers(): void {
    this.dropMarkers();
    if (!this.main || !this.showPatterns) return;
    const t = this.themeColors;
    const list: SeriesMarker<Time>[] = [];
    const byIndex = [...this.patternsByIndex().entries()].sort((a, b) => a[0] - b[0]);
    for (const [index, hits] of byIndex) {
      const time = this.candles[index]?.time as UTCTimestamp | undefined;
      if (time === undefined) continue;
      if (hits.some((h) => h.bias === "bullish")) list.push({ time, position: "belowBar", shape: "arrowUp", color: t.up });
      if (hits.some((h) => h.bias === "bearish")) list.push({ time, position: "aboveBar", shape: "arrowDown", color: t.down });
    }
    this.markers = createSeriesMarkers(this.main, list);
  }

  private hasVolume(): boolean {
    return this.candles.some((c) => c.volume > 0);
  }

  private rebuildVolume(): void {
    if (this.volume) {
      this.chart.removeSeries(this.volume);
      this.volume = null;
    }
    const show = this.showVolume && this.hasVolume();
    this.chart.priceScale("right").applyOptions({ scaleMargins: { top: 0.08, bottom: show ? 0.22 : 0.08 } });
    if (!show) return;
    const t = this.themeColors;
    this.volume = this.chart.addSeries(HistogramSeries, {
      priceFormat: { type: "volume" },
      priceScaleId: "volume",
      lastValueVisible: false,
      priceLineVisible: false,
    }, 0);
    this.chart.priceScale("volume").applyOptions({ scaleMargins: { top: 0.82, bottom: 0 } });
    this.volume.setData(
      this.candles.map((c) => ({
        time: c.time as UTCTimestamp,
        value: c.volume,
        color: withAlpha(c.close >= c.open ? t.up : t.down, 0.4),
      })),
    );
  }

  private rebuildIndicators(): void {
    for (const rt of this.runtimes) for (const s of rt.series) this.chart.removeSeries(s.api);
    this.runtimes = [];
    if (this.candles.length === 0) return;
    let pane = 1;
    for (const inst of this.instances) {
      const def = INDICATOR_BY_ID[inst.id];
      if (!def || !inst.visible) continue;
      const paneIndex = def.placement === "pane" ? pane++ : 0;
      this.runtimes.push(this.buildIndicator(inst, def, paneIndex));
    }
    // Give panels a sensible share of the height: the price chart stays dominant.
    const panes = this.chart.panes();
    panes.forEach((p, i) => p.setStretchFactor(i === 0 ? 4 : 1.15));
  }

  private outputColors(inst: IndicatorInstance, def: IndicatorDef): Record<string, string> {
    const palette = INDICATOR_COLORS[this.mode];
    const base = (n: number) => palette[(inst.slot + n) % palette.length];
    const out: Record<string, string> = {};
    if (def.id === "supertrend") {
      out.up = this.themeColors.up;
      out.down = this.themeColors.down;
    } else if (FAMILY_IDS.has(def.id)) {
      for (const o of def.outputs) out[o.key] = base(0);
    } else {
      let n = 0;
      for (const o of def.outputs) {
        if (o.kind === "histogram") out[o.key] = this.themeColors.up;
        else out[o.key] = base(n++);
      }
    }
    return out;
  }

  private buildIndicator(inst: IndicatorInstance, def: IndicatorDef, paneIndex: number): IndicatorRuntime {
    const result = computeIndicator(def, this.candles, inst.params);
    const shifts = def.shift ? def.shift(inst.params) : {};
    const colors = this.outputColors(inst, def);
    const step = this.barSeconds();
    const t = this.themeColors;
    const rt: IndicatorRuntime = { inst, def, series: [], values: {}, colors };
    const family = FAMILY_IDS.has(def.id);
    const precision = def.placement === "overlay" ? this.meta.decimals : 2;
    const priceFormat = VOLUME_FORMAT_IDS.has(def.id)
      ? ({ type: "volume" } as const)
      : ({ type: "price", precision, minMove: 1 / 10 ** precision } as const);

    for (const o of def.outputs) {
      const raw: Series = result[o.key] ?? [];
      const shift = shifts[o.key] ?? 0;
      const points: { time: number; value: number | null }[] = [];
      const lookup = new Map<number, number>();
      for (let i = 0; i < raw.length; i++) {
        const j = i + shift;
        if (j < 0) continue;
        const time = shift === 0 ? this.times[i] : indexToTime(this.times, j, step);
        const v = raw[i];
        points.push({ time, value: v });
        if (v !== null) lookup.set(time, v);
      }
      rt.values[o.key] = lookup;

      const color = colors[o.key];
      const base = {
        priceFormat,
        lastValueVisible: false,
        priceLineVisible: false,
        crosshairMarkerVisible: false,
      };
      let api: ISeriesApi<SeriesType>;
      if (o.kind === "histogram") {
        api = this.chart.addSeries(HistogramSeries, { ...base }, paneIndex);
        api.setData(
          points.map((p) =>
            p.value === null
              ? { time: p.time as UTCTimestamp }
              : { time: p.time as UTCTimestamp, value: p.value, color: withAlpha(p.value >= 0 ? t.up : t.down, 0.7) },
          ) as never,
        );
      } else {
        const lineOpts =
          o.kind === "dots"
            ? { lineVisible: false, pointMarkersVisible: true, pointMarkersRadius: 2, color }
            : {
                color,
                lineWidth: (o.main ? 2 : 1) as 1 | 2,
                lineStyle: family && !o.main ? LineStyle.Dashed : LineStyle.Solid,
              };
        api = this.chart.addSeries(LineSeries, { ...base, ...lineOpts }, paneIndex);
        api.setData(points.map((p) => (p.value === null ? { time: p.time as UTCTimestamp } : { time: p.time as UTCTimestamp, value: p.value })) as never);
      }
      rt.series.push({ key: o.key, api });
    }

    // Panel extras: a fixed range for bounded oscillators and dashed guide lines.
    if (def.placement === "pane" && rt.series.length > 0) {
      const anchor = rt.series[rt.series.findIndex((s) => def.outputs.find((o) => o.key === s.key)?.main) >= 0 ? rt.series.findIndex((s) => def.outputs.find((o) => o.key === s.key)?.main) : 0].api;
      if (def.range) {
        const [lo, hi] = def.range;
        anchor.applyOptions({ autoscaleInfoProvider: () => ({ priceRange: { minValue: lo, maxValue: hi } }) });
      }
      for (const price of def.levels ?? []) {
        anchor.createPriceLine({ price, color: withAlpha(t.muted, 0.45), lineWidth: 1, lineStyle: LineStyle.Dashed, axisLabelVisible: false, title: "" });
      }
    }
    return rt;
  }

  // ------------------------------------------------------------ axis text

  private applyLocalization(): void {
    const intraday = this.barSeconds() < 86400;
    const tz = axisTimeZone(this.barSeconds(), this.meta.timeZone);
    const fmt = (o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...o });
    const hm = fmt({ hour: "2-digit", minute: "2-digit", hour12: false });
    const dm = fmt({ day: "numeric", month: "short" });
    const full = fmt({ day: "numeric", month: "short", year: "numeric" });
    const mo = fmt({ month: "short" });
    const yr = fmt({ year: "numeric" });
    this.chart.applyOptions({
      localization: {
        timeFormatter: (time: Time) => {
          const d = new Date((time as number) * 1000);
          return intraday ? `${dm.format(d)} ${hm.format(d)}` : full.format(d);
        },
      },
      timeScale: {
        timeVisible: intraday,
        tickMarkFormatter: (time: Time, type: number) => {
          const d = new Date((time as number) * 1000);
          if (type === 0) return yr.format(d);
          if (type === 1) return mo.format(d);
          if (type === 2) return dm.format(d);
          return hm.format(d);
        },
      },
    });
  }

  // ------------------------------------------------------------ legend

  private onCrosshair(param: MouseEventParams<Time>): void {
    const time = param.time as number | undefined;
    this.emitLegend(time ?? null);
  }

  private emitLegend(time: number | null): void {
    const n = this.display.length;
    if (n === 0) {
      this.events.onLegend(null);
      return;
    }
    const idx = time !== null && this.timeIndex.has(time) ? this.timeIndex.get(time)! : n - 1;
    const c = this.display[idx];
    const prev = idx > 0 ? this.display[idx - 1].close : c.open;
    const key = `${idx}|${c.close}|${this.runtimes.length}|${this.display.length}|${this.showPatterns}`;
    if (key === this.lastLegendKey && time === null) return;
    this.lastLegendKey = key;
    const decimals = this.meta.decimals;
    const barTime = c.time;
    const indicators: LegendIndicator[] = this.runtimes.map((rt) => {
      const values: LegendValue[] = [];
      for (const o of rt.def.outputs) {
        const v = rt.values[o.key]?.get(barTime);
        if (v === undefined) {
          values.push({ label: o.label, text: "–", color: rt.colors[o.key] });
          continue;
        }
        const places = rt.def.placement === "overlay" ? decimals : Math.abs(v) >= 1000 ? 0 : 2;
        values.push({ label: o.label, text: v.toLocaleString("en-US", { maximumFractionDigits: places, minimumFractionDigits: places }), color: rt.colors[o.key] });
      }
      const params = rt.def.params.map((p) => rt.inst.params[p.key] ?? p.default).join(", ");
      return { uid: rt.inst.uid, title: `${shortName(rt.def)}${params ? ` ${params}` : ""}`, values };
    });
    this.events.onLegend({
      time: barTime,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: this.candles[idx]?.volume ?? 0,
      change: c.close - prev,
      changePct: prev === 0 ? null : ((c.close - prev) / prev) * 100,
      indicators,
      patterns: (this.patternsByIndex().get(idx) ?? []).map((h) => ({ id: h.id, name: PATTERN_BY_ID[h.id].name, bias: h.bias })),
    });
  }

  // ------------------------------------------------------------ drawing interaction

  private local(clientX: number, clientY: number): XY {
    const r = this.container.getBoundingClientRect();
    return { x: clientX - r.left, y: clientY - r.top };
  }

  /** True when the point is inside the price pane (not an axis, not an indicator panel). */
  private inMainPane(p: XY): boolean {
    const w = this.chart.timeScale().width();
    const h = this.chart.paneSize(0).height;
    return p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
  }

  private pointAt(p: XY): DrawPoint | null {
    if (!this.main || this.times.length === 0) return null;
    const logical = this.chart.timeScale().coordinateToLogical(p.x);
    const raw = this.main.coordinateToPrice(p.y);
    if (logical === null || raw === null) return null;
    let price: number = raw;
    let index = Number(logical);
    if (this.magnet) {
      index = Math.round(index);
      const bar = this.display[index];
      if (bar) price = magnetPrice(bar, price, (v) => this.main!.priceToCoordinate(v));
    }
    return { t: indexToTime(this.times, index, this.barSeconds()), p: price };
  }

  private select(id: string | null): void {
    if (this.selected === id) return;
    this.selected = id;
    this.events.onSelect(id);
    this.primitive.redraw();
  }

  private commit(list: Drawing[]): void {
    this.drawingList = list;
    this.events.onDrawingsChange(list);
    this.primitive.redraw();
  }

  private updateDrawing(id: string, fn: (d: Drawing) => Drawing): void {
    this.commit(this.drawingList.map((d) => (d.id === id ? fn(d) : d)));
  }

  private bindPointer(): void {
    const el = this.container;
    const stop = (e: Event) => {
      if (this.claimed) {
        e.stopPropagation();
        if (e.cancelable) e.preventDefault();
      }
    };
    const onDown = (e: PointerEvent) => {
      this.claimed = false;
      if (e.button !== 0 && e.pointerType === "mouse") return;
      const p = this.local(e.clientX, e.clientY);
      if (!this.inMainPane(p)) return;
      const tolerance = e.pointerType === "touch" ? 14 : 8;

      if (this.tool) {
        const pt = this.pointAt(p);
        if (!pt) return;
        this.claimed = true;
        const need = POINTS_NEEDED[this.tool];
        if (this.pending) {
          this.pending = { ...this.pending, points: [this.pending.points[0], pt] };
          this.finishPending();
        } else if (need === 1) {
          this.pending = { id: newId("d"), kind: this.tool, points: [pt], color: this.color, text: this.tool === "text" ? "Note" : undefined };
          this.finishPending();
        } else {
          this.pending = { id: newId("d"), kind: this.tool, points: [pt, pt], color: this.color };
          this.gesture = { kind: "create", startX: p.x, startY: p.y, moved: false };
        }
        el.setPointerCapture?.(e.pointerId);
        this.primitive.redraw();
        stop(e);
        return;
      }

      const hit = this.primitive.findAt(p.x, p.y, tolerance);
      if (hit) {
        const d = this.drawingList.find((x) => x.id === hit.id)!;
        const pt = this.pointAt(p);
        if (!pt) return;
        this.claimed = true;
        this.select(hit.id);
        this.gesture = {
          kind: "move",
          id: hit.id,
          handle: hit.handle,
          orig: d.points.map((q) => ({ ...q })),
          startIndex: timeToIndex(this.times, pt.t, this.barSeconds()),
          startPrice: pt.p,
        };
        el.setPointerCapture?.(e.pointerId);
        stop(e);
      } else {
        this.select(null);
      }
    };

    const onMove = (e: PointerEvent) => {
      if (!this.claimed && !this.pending) return;
      const p = this.local(e.clientX, e.clientY);
      if (this.pending && this.tool) {
        const pt = this.pointAt(p);
        if (pt) this.pending = { ...this.pending, points: [this.pending.points[0], pt] };
        if (this.gesture?.kind === "create" && Math.hypot(p.x - this.gesture.startX, p.y - this.gesture.startY) > 6) this.gesture.moved = true;
        this.primitive.redraw();
        stop(e);
        return;
      }
      if (this.gesture?.kind === "move") {
        const g = this.gesture;
        const pt = this.pointAt(p);
        if (!pt) return;
        const dIndex = timeToIndex(this.times, pt.t, this.barSeconds()) - g.startIndex;
        const dPrice = pt.p - g.startPrice;
        const moved = g.orig.map((q, i) => {
          if (g.handle !== null && g.handle !== i) return q;
          const idx = timeToIndex(this.times, q.t, this.barSeconds()) + (g.handle === null ? dIndex : timeToIndex(this.times, pt.t, this.barSeconds()) - timeToIndex(this.times, q.t, this.barSeconds()));
          return g.handle === null ? { t: indexToTime(this.times, idx, this.barSeconds()), p: q.p + dPrice } : { t: pt.t, p: pt.p };
        });
        this.drawingList = this.drawingList.map((d) => (d.id === g.id ? { ...d, points: moved } : d));
        this.primitive.redraw();
        stop(e);
      }
    };

    const onUp = (e: PointerEvent) => {
      if (this.gesture?.kind === "create" && this.pending) {
        // Dragged out a shape: finish on release. A plain tap leaves it waiting for the second tap.
        if (this.gesture.moved) this.finishPending();
        this.gesture = null;
      } else if (this.gesture?.kind === "move") {
        this.gesture = null;
        this.events.onDrawingsChange(this.drawingList);
      }
      if (el.hasPointerCapture?.(e.pointerId)) el.releasePointerCapture(e.pointerId);
      stop(e);
      this.claimed = false;
    };

    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.isContentEditable)) return;
      if (e.key === "Escape") this.cancel();
      else if ((e.key === "Delete" || e.key === "Backspace") && this.selected) {
        e.preventDefault();
        this.deleteSelected();
      }
    };

    el.addEventListener("pointerdown", onDown, { capture: true });
    window.addEventListener("pointermove", onMove, { capture: true });
    window.addEventListener("pointerup", onUp, { capture: true });
    window.addEventListener("pointercancel", onUp, { capture: true });
    window.addEventListener("keydown", onKey);
    // The chart itself listens for mouse and touch events, so stop those too while a gesture is ours.
    const compat = ["mousedown", "touchstart", "mousemove", "touchmove", "mouseup", "touchend"] as const;
    for (const type of compat) el.addEventListener(type, stop, { capture: true, passive: false });
    this.disposers.push(() => {
      el.removeEventListener("pointerdown", onDown, { capture: true });
      window.removeEventListener("pointermove", onMove, { capture: true });
      window.removeEventListener("pointerup", onUp, { capture: true });
      window.removeEventListener("pointercancel", onUp, { capture: true });
      window.removeEventListener("keydown", onKey);
      for (const type of compat) el.removeEventListener(type, stop, { capture: true });
    });
  }

  private finishPending(): void {
    const d = this.pending;
    this.pending = null;
    this.gesture = null;
    if (!d) return;
    // Throw away shapes with no size, which come from a double tap on one spot.
    const tiny =
      d.points.length === 2 &&
      d.kind !== "text" &&
      Math.abs(timeToIndex(this.times, d.points[0].t, this.barSeconds()) - timeToIndex(this.times, d.points[1].t, this.barSeconds())) < 0.2 &&
      Math.abs(d.points[0].p - d.points[1].p) < 1e-9;
    this.tool = null;
    this.container.style.cursor = "";
    if (!tiny) {
      this.commit([...this.drawingList, d]);
      this.selected = d.id;
      this.events.onSelect(d.id);
    }
    this.events.onToolDone();
    this.primitive.redraw();
  }
}

function shortName(def: IndicatorDef): string {
  const map: Record<string, string> = {
    bb: "BB",
    keltner: "KC",
    donchian: "DC",
    ichimoku: "Ichimoku",
    supertrend: "Supertrend",
    psar: "SAR",
    macd: "MACD",
    rsi: "RSI",
    stoch: "Stoch",
    stochrsi: "StochRSI",
    sma: "SMA",
    ema: "EMA",
    wma: "WMA",
    hma: "HMA",
    dema: "DEMA",
    tema: "TEMA",
    vwma: "VWMA",
    vwap: "VWAP",
    adx: "ADX",
    atr: "ATR",
    cci: "CCI",
    obv: "OBV",
    mfi: "MFI",
    cmf: "CMF",
    adl: "A/D",
    willr: "%R",
    roc: "ROC",
    mom: "Mom",
    ao: "AO",
    trix: "TRIX",
    uo: "UO",
    tsi: "TSI",
    ppo: "PPO",
    cmo: "CMO",
    dpo: "DPO",
    coppock: "Coppock",
    aroon: "Aroon",
    vortex: "Vortex",
    stdev: "StDev",
    hv: "HV",
    bbpb: "%B",
    bbw: "BBW",
    force: "Force",
    chaikinosc: "Chaikin",
    envelope: "Env",
  };
  return map[def.id] ?? def.name;
}

export { shortName };
