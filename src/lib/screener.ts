import { CLASS_LABEL } from "./market/instruments";
import type { AssetClass, Instrument, Quote } from "./market/types";

export interface ScreenRow {
  inst: Instrument;
  quote: Quote | null;
}

export type SortKey = "gainers" | "losers" | "name";

export interface ScreenOptions {
  /** One asset class, or all when omitted. */
  cls?: AssetClass;
  /** Matches ticker or name, ignoring case. */
  text?: string;
  /** Keep only moves of at least this many percent, up or down. */
  minMovePct?: number;
  sort: SortKey;
}

/** Filters and sorts rows. Rows with no price yet go last, whatever the sort. */
export function screen(rows: ScreenRow[], o: ScreenOptions): ScreenRow[] {
  const text = (o.text ?? "").trim().toLowerCase();
  const min = o.minMovePct ?? 0;
  const kept = rows.filter((r) => {
    if (o.cls && r.inst.class !== o.cls) return false;
    if (text && !`${r.inst.ticker} ${r.inst.name}`.toLowerCase().includes(text)) return false;
    if (min > 0) {
      if (!r.quote) return false;
      if (Math.abs(r.quote.changePct) < min) return false;
    }
    return true;
  });
  const byName = (a: ScreenRow, b: ScreenRow) => a.inst.ticker.localeCompare(b.inst.ticker);
  return kept.sort((a, b) => {
    if (o.sort === "name") return byName(a, b);
    const x = a.quote?.changePct;
    const y = b.quote?.changePct;
    if (x === undefined && y === undefined) return byName(a, b);
    if (x === undefined) return 1;
    if (y === undefined) return -1;
    return (o.sort === "gainers" ? y - x : x - y) || byName(a, b);
  });
}

const CLASS_ORDER: AssetClass[] = ["equity_in", "equity_us", "crypto", "forex", "commodity", "index"];

export interface HeatGroup {
  key: string;
  label: string;
  rows: ScreenRow[];
}

/** Groups rows for the heatmap: stocks by sector, everything else by market. */
export function groupForHeatmap(rows: ScreenRow[]): HeatGroup[] {
  const groups = new Map<string, HeatGroup>();
  for (const r of rows) {
    const sector = r.inst.class === "equity_in" || r.inst.class === "equity_us" ? r.inst.sector : undefined;
    const key = sector ? `${r.inst.class}:${sector}` : r.inst.class;
    const label = sector ? `${CLASS_LABEL[r.inst.class]} · ${sector}` : CLASS_LABEL[r.inst.class];
    const g = groups.get(key) ?? { key, label, rows: [] };
    g.rows.push(r);
    groups.set(key, g);
  }
  // A fixed order, so tiles do not jump between groups every time a price changes.
  const order = (g: HeatGroup) => CLASS_ORDER.indexOf(g.rows[0].inst.class);
  return [...groups.values()].sort((a, b) => order(a) - order(b) || a.label.localeCompare(b.label));
}

/** 0 (day low) to 1 (day high): where the price sits in today's range. Null when the range is unknown or flat. */
export function rangePosition(q: Pick<Quote, "price" | "dayLow" | "dayHigh">): number | null {
  const span = q.dayHigh - q.dayLow;
  if (!(span > 0) || !Number.isFinite(span)) return null;
  return Math.min(1, Math.max(0, (q.price - q.dayLow) / span));
}

/** Strength of a heatmap colour for a percentage move: 0 for no move, rising to a cap at 5%. */
export function heatStrength(changePct: number): number {
  if (!Number.isFinite(changePct) || changePct === 0) return 0;
  const s = Math.min(Math.abs(changePct) / 5, 1);
  return 0.12 + s * 0.46;
}
