import type { Db } from "../db";
import { num } from "../db";
import { getInstrument } from "../market/instruments";
import type { AssetClass } from "../market/types";
import { roundMoney } from "./rules";
import type { TradeRow } from "./types";

export interface EquityPoint {
  t: string;
  equity: number;
}

export interface ClassBreakdown {
  class: AssetClass;
  closed: number;
  netPnl: number;
}

export interface Analytics {
  /** Every fill, opening and closing. */
  fills: number;
  /** Fills that closed part or all of a position (non-zero realised P&L). */
  closed: number;
  wins: number;
  losses: number;
  /** 0 to 100, or null before the first closed trade. */
  winRate: number | null;
  avgWin: number | null;
  avgLoss: number | null;
  /** Average win divided by average loss size. */
  payoffRatio: number | null;
  /** Gross profit divided by gross loss. Null when there are no losses yet. */
  profitFactor: number | null;
  /** Average net result per closed trade. */
  expectancy: number | null;
  best: number | null;
  worst: number | null;
  totalFees: number;
  /** Realised P&L minus all fees. */
  netRealised: number;
  maxWinStreak: number;
  maxLossStreak: number;
  /** Largest peak-to-trough fall of the equity curve, as a percentage of the peak. */
  maxDrawdownPct: number | null;
  maxDrawdownAmount: number | null;
  byClass: ClassBreakdown[];
  curve: EquityPoint[];
}

const MAX_CURVE_POINTS = 240;

function downsample<T>(items: T[], max: number): T[] {
  if (items.length <= max) return items;
  const out: T[] = [];
  for (let i = 0; i < max; i++) out.push(items[Math.round((i * (items.length - 1)) / (max - 1))]);
  return out;
}

/**
 * Pure statistics from the trade list and equity snapshots. A closed trade is a fill that
 * realised profit or loss; it counts as a win or a loss after that fill's own fees. Fees paid
 * on opening fills are included in `totalFees` and `netRealised` but not attributed to a trade.
 */
export function computeAnalytics(trades: TradeRow[], snapshots: EquityPoint[]): Analytics {
  const sorted = [...trades].sort((a, b) => a.executedAt.localeCompare(b.executedAt));
  const closes = sorted.filter((t) => t.realizedPnl !== 0);
  const nets = closes.map((t) => t.realizedPnl - t.fees);

  const wins = nets.filter((n) => n > 0);
  const losses = nets.filter((n) => n < 0);
  const grossWin = wins.reduce((s, n) => s + n, 0);
  const grossLoss = -losses.reduce((s, n) => s + n, 0);
  const avgWin = wins.length ? grossWin / wins.length : null;
  const avgLoss = losses.length ? grossLoss / losses.length : null;

  let winStreak = 0;
  let lossStreak = 0;
  let maxWin = 0;
  let maxLoss = 0;
  for (const n of nets) {
    if (n > 0) {
      winStreak++;
      lossStreak = 0;
    } else if (n < 0) {
      lossStreak++;
      winStreak = 0;
    } else {
      winStreak = 0;
      lossStreak = 0;
    }
    maxWin = Math.max(maxWin, winStreak);
    maxLoss = Math.max(maxLoss, lossStreak);
  }

  let peak = -Infinity;
  let ddPct = 0;
  let ddAmount = 0;
  for (const p of snapshots) {
    peak = Math.max(peak, p.equity);
    if (peak > 0) {
      const dd = (peak - p.equity) / peak;
      if (dd > ddPct) {
        ddPct = dd;
        ddAmount = peak - p.equity;
      }
    }
  }

  const byClassMap = new Map<AssetClass, ClassBreakdown>();
  closes.forEach((t, i) => {
    const cls = getInstrument(t.symbol)?.class;
    if (!cls) return;
    const row = byClassMap.get(cls) ?? { class: cls, closed: 0, netPnl: 0 };
    row.closed++;
    row.netPnl += nets[i];
    byClassMap.set(cls, row);
  });

  const totalFees = sorted.reduce((s, t) => s + t.fees, 0);
  const realised = sorted.reduce((s, t) => s + t.realizedPnl, 0);

  return {
    fills: sorted.length,
    closed: closes.length,
    wins: wins.length,
    losses: losses.length,
    winRate: closes.length ? (wins.length / closes.length) * 100 : null,
    avgWin: avgWin === null ? null : roundMoney(avgWin),
    avgLoss: avgLoss === null ? null : roundMoney(avgLoss),
    payoffRatio: avgWin !== null && avgLoss !== null && avgLoss > 0 ? avgWin / avgLoss : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    expectancy: closes.length ? roundMoney(nets.reduce((s, n) => s + n, 0) / closes.length) : null,
    best: nets.length ? roundMoney(Math.max(...nets)) : null,
    worst: nets.length ? roundMoney(Math.min(...nets)) : null,
    totalFees: roundMoney(totalFees),
    netRealised: roundMoney(realised - totalFees),
    maxWinStreak: maxWin,
    maxLossStreak: maxLoss,
    maxDrawdownPct: snapshots.length >= 2 ? ddPct * 100 : null,
    maxDrawdownAmount: snapshots.length >= 2 ? roundMoney(ddAmount) : null,
    byClass: [...byClassMap.values()].map((r) => ({ ...r, netPnl: roundMoney(r.netPnl) })).sort((a, b) => b.closed - a.closed),
    curve: downsample(snapshots, MAX_CURVE_POINTS),
  };
}

/** Loads up to 5,000 fills and 5,000 equity snapshots for one user and computes the statistics. */
export async function getAnalytics(db: Db, userId: string): Promise<Analytics> {
  const tradeRows = await db.query(`select * from trades where user_id = $1 order by executed_at desc limit 5000`, [userId]);
  const trades: TradeRow[] = tradeRows.map((r) => ({
    id: String(r.id),
    orderId: (r.order_id as string | null) ?? null,
    symbol: String(r.symbol),
    side: r.side as TradeRow["side"],
    product: r.product as TradeRow["product"],
    quantity: num(r.quantity),
    price: num(r.price),
    fees: num(r.fees),
    realizedPnl: num(r.realized_pnl),
    note: (r.note as string | null) ?? null,
    executedAt: new Date(r.executed_at as string).toISOString(),
  }));
  const snapRows = await db.query(`select taken_at, equity from equity_snapshots where user_id = $1 order by taken_at asc limit 5000`, [userId]);
  const snapshots = snapRows.map((r) => ({ t: new Date(r.taken_at as string).toISOString(), equity: num(r.equity) }));
  return computeAnalytics(trades, snapshots);
}
