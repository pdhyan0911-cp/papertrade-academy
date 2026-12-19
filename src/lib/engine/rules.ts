import type { AssetClass, Instrument, QuoteCurrency, WalletCurrency } from "../market/types";

export type Product = "delivery" | "margin";
export type Side = "buy" | "sell";
export type OrderType = "market" | "limit" | "stop" | "stop_limit";

export const START_BALANCE: Record<WalletCurrency, number> = { USD: 100_000, INR: 1_000_000 };

export const roundMoney = (n: number): number => Math.round(n * 10_000) / 10_000;
const EPS = 1e-9;

interface ClassRule {
  products: Product[];
  /** Maximum leverage on the margin product. */
  leverage: number;
  halfSpreadBps: number;
  impactCapBps: number;
  /** Order size (in USD) at which price impact reaches 10 bps. */
  liquidityUsd: number;
}

export const CLASS_RULES: Record<AssetClass, ClassRule> = {
  equity_in: { products: ["delivery", "margin"], leverage: 5, halfSpreadBps: 1.5, impactCapBps: 30, liquidityUsd: 2_000_000 },
  equity_us: { products: ["delivery", "margin"], leverage: 4, halfSpreadBps: 1, impactCapBps: 30, liquidityUsd: 20_000_000 },
  crypto: { products: ["delivery", "margin"], leverage: 5, halfSpreadBps: 3, impactCapBps: 40, liquidityUsd: 5_000_000 },
  forex: { products: ["margin"], leverage: 20, halfSpreadBps: 0.8, impactCapBps: 10, liquidityUsd: 100_000_000 },
  commodity: { products: ["margin"], leverage: 10, halfSpreadBps: 2, impactCapBps: 25, liquidityUsd: 20_000_000 },
  index: { products: [], leverage: 1, halfSpreadBps: 0, impactCapBps: 0, liquidityUsd: 1 },
  // Contracts always use the margin product, and their margin comes from contract rules, not from leverage.
  option: { products: ["margin"], leverage: 1, halfSpreadBps: 50, impactCapBps: 120, liquidityUsd: 300_000 },
  future: { products: ["margin"], leverage: 1, halfSpreadBps: 1.5, impactCapBps: 15, liquidityUsd: 5_000_000 },
};

export function productsFor(inst: Instrument): Product[] {
  return CLASS_RULES[inst.class].products;
}

export function leverageFor(inst: Instrument, product: Product): number {
  return product === "margin" ? CLASS_RULES[inst.class].leverage : 1;
}

/** Wallet units per one unit of the instrument's quote currency. */
export function toWalletRate(
  quote: QuoteCurrency,
  wallet: WalletCurrency,
  usdPerUnit: Record<QuoteCurrency, number>,
): number {
  return usdPerUnit[quote] / usdPerUnit[wallet];
}

/** Total slippage in basis points for a market order: half spread plus size impact. */
export function slippageBps(inst: Instrument, notionalUsd: number): number {
  const r = CLASS_RULES[inst.class];
  const impact = Math.min(r.impactCapBps, (notionalUsd / r.liquidityUsd) * 10);
  return r.halfSpreadBps * (inst.spreadMult ?? 1) + impact;
}

export function applySlippage(price: number, side: Side, bps: number): number {
  return side === "buy" ? price * (1 + bps / 10_000) : price * (1 - bps / 10_000);
}

export interface FeeBreakdown {
  brokerage: number;
  exchange: number;
  taxes: number;
  /** Everything above, in the instrument's quote currency. */
  total: number;
}

/**
 * Approximate charges, for education. Real rates change; this models their shape:
 * India (STT, stamp duty, GST, capped brokerage), US (SEC and FINRA fees on sells),
 * crypto (taker fee), forex (cost is in the spread), commodity futures (small clearing fee).
 */
/** Indian futures and options: STT on the sell side (from April 2026: 0.05 percent futures, 0.15 percent of premium for options), stamp duty on the buy side, GST on charges. */
function indiaDerivativeFees(cls: "option" | "future", side: Side, value: number) {
  const brokerage = cls === "option" ? 20 : Math.min(20, value * 0.0003);
  const exchange = value * (cls === "option" ? 0.00035 : 0.0000183);
  const sebi = value * 0.000001;
  const stt = side === "sell" ? value * (cls === "option" ? 0.0015 : 0.0005) : 0;
  const stamp = side === "buy" ? value * (cls === "option" ? 0.00003 : 0.00002) : 0;
  const gst = (brokerage + exchange + sebi) * 0.18;
  return { brokerage, exchange, taxes: stt + stamp + sebi + gst };
}

/** US options: a per-contract commission, and regulatory fees on sells. A contract is 100 shares. */
function usOptionFees(side: Side, qty: number, value: number) {
  const contracts = qty / 100;
  return { brokerage: 0.65 * contracts, exchange: 0, taxes: side === "sell" ? value * 0.0000278 + 0.00279 * contracts : 0 };
}

export function computeFees(
  inst: Instrument,
  side: Side,
  product: Product,
  qty: number,
  price: number,
): FeeBreakdown {
  const value = qty * price;
  let brokerage = 0;
  let exchange = 0;
  let taxes = 0;

  switch (inst.class) {
    case "equity_in": {
      brokerage = product === "margin" ? Math.min(20, value * 0.0003) : 0;
      exchange = value * 0.0000297;
      const sebi = value * 0.000001;
      const stt = product === "delivery" ? value * 0.001 : side === "sell" ? value * 0.00025 : 0;
      const stamp = side === "buy" ? value * (product === "delivery" ? 0.00015 : 0.00003) : 0;
      const gst = (brokerage + exchange + sebi) * 0.18;
      taxes = stt + stamp + sebi + gst;
      break;
    }
    case "equity_us": {
      if (side === "sell") {
        taxes = value * 0.0000278 + Math.min(0.000166 * qty, 8.3);
      }
      break;
    }
    case "crypto":
      brokerage = value * 0.001;
      break;
    case "commodity":
      exchange = value * 0.00005;
      break;
    case "option":
    case "future": {
      const f = inst.exchange === "NSE-FO" ? indiaDerivativeFees(inst.class, side, value) : usOptionFees(side, qty, value);
      brokerage = f.brokerage;
      exchange = f.exchange;
      taxes = f.taxes;
      break;
    }
    case "forex":
    case "index":
      break;
  }
  const total = brokerage + exchange + taxes;
  return { brokerage, exchange, taxes, total };
}

/**
 * Charges when a contract expires and is cash-settled. There is no brokerage. An Indian option that a
 * buyer holds to expiry in the money pays securities transaction tax on its settlement value, a
 * well-known trap, so a small profit can turn into a loss. Everything else settles free.
 */
export function settlementFees(inst: Instrument, side: Side, qty: number, settlementPrice: number): FeeBreakdown {
  const taxes = inst.class === "option" && inst.exchange === "NSE-FO" && side === "sell" ? qty * settlementPrice * 0.0015 : 0;
  return { brokerage: 0, exchange: 0, taxes, total: taxes };
}

export interface PositionState {
  /** Signed: positive long, negative short. */
  quantity: number;
  /** Average entry price in the instrument's quote currency. */
  avgPrice: number;
  /** Wallet units per quote unit at entry, cost-weighted. */
  avgFx: number;
  marginBlocked: number;
}

export interface FillInput {
  side: Side;
  qty: number;
  price: number;
  /** Wallet units per quote unit now. */
  fx: number;
  product: Product;
  leverage: number;
  /** Margin to block per unit of new exposure, in the instrument's currency. Replaces price / leverage when given (contracts). */
  marginPerUnit?: number;
}

export interface FillResult {
  position: PositionState | null;
  /** Profit or loss on the part of the fill that closed existing exposure, in wallet currency. */
  realized: number;
  /** Change in cash from the trade itself, before fees. */
  cashDelta: number;
  /** Change in blocked margin (new minus old). */
  marginDelta: number;
  closedQty: number;
  openedQty: number;
}

/**
 * Pure position accounting shared by every fill.
 * Delivery: cash pays for purchases in full and receives sale proceeds.
 * Margin: cash only moves by realized profit or loss; margin is blocked, not spent.
 */
export function applyFill(pos: PositionState | null, f: FillInput): FillResult {
  const q0 = pos?.quantity ?? 0;
  const delta = f.side === "buy" ? f.qty : -f.qty;
  const sameDirection = Math.abs(q0) < EPS || Math.sign(q0) === Math.sign(delta);

  const closedQty = sameDirection ? 0 : Math.min(Math.abs(q0), f.qty);
  const openedQty = f.qty - closedQty;

  let avg = pos?.avgPrice ?? 0;
  let avgFx = pos?.avgFx ?? f.fx;
  let blocked = pos?.marginBlocked ?? 0;
  const oldBlocked = blocked;
  let remaining = q0;
  let realized = 0;
  let cashDelta = 0;

  if (closedQty > EPS) {
    const dir = Math.sign(q0);
    realized = dir * closedQty * (f.price * f.fx - avg * avgFx);
    blocked -= oldBlocked * (closedQty / Math.abs(q0));
    remaining = q0 - dir * closedQty;
    cashDelta += f.product === "delivery" ? closedQty * f.price * f.fx : realized;
  }

  let newQty = remaining;
  if (openedQty > EPS) {
    const dir = Math.sign(delta);
    const oldAbs = Math.abs(remaining);
    if (oldAbs < EPS) {
      avg = f.price;
      avgFx = f.fx;
    } else {
      const oldCost = oldAbs * avg;
      const addCost = openedQty * f.price;
      avgFx = (oldCost * avgFx + addCost * f.fx) / (oldCost + addCost);
      avg = (oldCost + addCost) / (oldAbs + openedQty);
    }
    newQty = remaining + dir * openedQty;
    if (f.product === "delivery") cashDelta -= openedQty * f.price * f.fx;
    else blocked += openedQty * (f.marginPerUnit ?? f.price / f.leverage) * f.fx;
  }

  const flat = Math.abs(newQty) < EPS;
  return {
    position: flat ? null : { quantity: newQty, avgPrice: avg, avgFx, marginBlocked: flat ? 0 : blocked },
    realized,
    cashDelta,
    marginDelta: (flat ? 0 : blocked) - oldBlocked,
    closedQty,
    openedQty,
  };
}

/** True when qty is a whole multiple of the step (floating point safe). */
export function isValidQuantity(qty: number, step: number): boolean {
  if (!Number.isFinite(qty) || qty <= 0 || qty + EPS < step) return false;
  const units = qty / step;
  return Math.abs(units - Math.round(units)) < 1e-6;
}

/** Unrealized P&L in wallet currency for an open position. */
export function unrealizedPnl(pos: PositionState, ltp: number, fxNow: number): number {
  return pos.quantity * (ltp * fxNow - pos.avgPrice * pos.avgFx);
}
