import { z } from "zod";
import { INDICATOR_BY_ID } from "@/lib/indicators/catalog";
import type { Candle, Interval } from "@/lib/market/types";

export const CHART_TYPES = ["candles", "hollow", "heikin", "bars", "line", "area", "baseline"] as const;
export type ChartType = (typeof CHART_TYPES)[number];

export const SCALE_MODES = ["normal", "log", "percent"] as const;
export type ScaleMode = (typeof SCALE_MODES)[number];

export const INTERVALS: Interval[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"];

// ------------------------------------------------------------------ Heikin-Ashi

/** Smoothed candles. Time and volume are kept so they line up with the normal chart. */
export function heikinAshi(candles: Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    const close = (c.open + c.high + c.low + c.close) / 4;
    const open = i === 0 ? (c.open + c.close) / 2 : (out[i - 1].open + out[i - 1].close) / 2;
    out.push({
      time: c.time,
      open,
      close,
      high: Math.max(c.high, open, close),
      low: Math.min(c.low, open, close),
      volume: c.volume,
    });
  }
  return out;
}

// ------------------------------------------------------------------ Drawings

export const DRAWING_KINDS = ["trend", "ray", "hline", "vline", "rect", "fib", "text", "measure"] as const;
export type DrawingKind = (typeof DRAWING_KINDS)[number];

export const POINTS_NEEDED: Record<DrawingKind, number> = {
  trend: 2,
  ray: 2,
  hline: 1,
  vline: 1,
  rect: 2,
  fib: 2,
  text: 1,
  measure: 2,
};

export interface DrawPoint {
  /** Unix seconds. May lie after the last candle. */
  t: number;
  p: number;
}

export interface Drawing {
  id: string;
  kind: DrawingKind;
  points: DrawPoint[];
  color: string;
  text?: string;
}

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

// ------------------------------------------------------------------ Saved layout

export const MAX_INDICATORS = 12;
export const MAX_DRAWINGS_PER_SYMBOL = 100;

export interface IndicatorInstance {
  uid: string;
  id: string;
  params: Record<string, number>;
  /** Colour slot, fixed when the indicator is added so colours never shift. */
  slot: number;
  visible: boolean;
}

const point = z.object({ t: z.number().finite(), p: z.number().finite() });
const drawingSchema = z
  .object({
    id: z.string().min(1).max(40),
    kind: z.enum(DRAWING_KINDS),
    points: z.array(point).min(1).max(2),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
    text: z.string().max(80).optional(),
  })
  .refine((d) => d.points.length === POINTS_NEEDED[d.kind]);

const indicatorSchema = z.object({
  uid: z.string().min(1).max(40),
  id: z.string().refine((id) => id in INDICATOR_BY_ID),
  params: z.record(z.string(), z.number().finite()),
  slot: z.number().int().min(0).max(50),
  visible: z.boolean(),
});

const layoutSchema = z.object({
  v: z.literal(1),
  chartType: z.enum(CHART_TYPES),
  scale: z.enum(SCALE_MODES),
  showVolume: z.boolean(),
  /** Mark candlestick patterns on the chart. Optional in old saved layouts. */
  showPatterns: z.boolean().default(false),
  magnet: z.boolean(),
  indicators: z.array(indicatorSchema).max(MAX_INDICATORS),
  drawings: z.record(z.string(), z.array(drawingSchema).max(MAX_DRAWINGS_PER_SYMBOL)),
});

export type Layout = z.infer<typeof layoutSchema>;

export const DEFAULT_LAYOUT: Layout = {
  v: 1,
  chartType: "candles",
  scale: "normal",
  showVolume: true,
  showPatterns: false,
  magnet: false,
  indicators: [],
  drawings: {},
};

/** Parse saved layout text. Anything damaged falls back to the default instead of breaking the page. */
export function parseLayout(raw: string | null): Layout {
  if (!raw || raw.length > 400_000) return structuredClone(DEFAULT_LAYOUT);
  try {
    const parsed = layoutSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : structuredClone(DEFAULT_LAYOUT);
  } catch {
    return structuredClone(DEFAULT_LAYOUT);
  }
}

const KEY = "pt_chart_layout_v1";

export function loadLayout(): Layout {
  try {
    return parseLayout(localStorage.getItem(KEY));
  } catch {
    return structuredClone(DEFAULT_LAYOUT);
  }
}

export function saveLayout(layout: Layout): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(layout));
  } catch {
    // Storage can be full or blocked. The chart still works, it just won't remember.
  }
}

export function newId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

/**
 * Time zone for axis and crosshair dates. Intraday bars read in the exchange's own
 * time. Daily and weekly bars stand for a calendar date and are stamped at or after
 * 00:00 UTC, so they must be read in UTC: in New York, a bar stamped 00:00 UTC on
 * 1 September would be labelled 31 August.
 */
export function axisTimeZone(barSeconds: number, exchangeTimeZone: string): string {
  return barSeconds < 86400 ? exchangeTimeZone : "UTC";
}
