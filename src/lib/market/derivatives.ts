import { price as bsPrice, strikeStep } from "../options";
import { holidayName, isCovered, type CalendarId } from "./holidays";
import { localParts } from "./hours";
import type { Candle, Instrument, Quote } from "./types";

/**
 * Simulated options and futures.
 *
 * There is no feed for contract prices here. Every contract is priced from its underlying's delayed
 * quote with a model: Black-Scholes for options (one fixed volatility per kind of underlying, no
 * smile, no dividends) and cost of carry for futures. Contract symbols are built from their parts,
 * so any listed expiry and strike exists without a catalog entry:
 *
 *   OPT~NSE:RELIANCE~20261229~C~1500    a call
 *   FUT~NSE:RELIANCE~20261229           a future
 *
 * Lot sizes are illustrative, set from a target contract value. They are not exchange lot sizes.
 * Contracts are cash-settled at the underlying's closing price on the expiry date, including
 * Indian stock contracts, which the real exchange settles by delivery.
 */

export type DerivMarket = "IN" | "US";
export type DerivKind = "option" | "future";
export type OptionRight = "C" | "P";

export interface ContractRef {
  kind: DerivKind;
  /** Symbol of the underlying instrument, for example "NSE:RELIANCE". */
  underlying: string;
  /** Expiry date as YYYYMMDD. */
  expiry: string;
  strike?: number;
  right?: OptionRight;
}

export interface DerivativeSpec extends ContractRef {
  lot: number;
  market: DerivMarket;
}

export const CONTRACT_PREFIX: Record<DerivKind, string> = { option: "OPT", future: "FUT" };

/* ------------------------------------------------------------------ symbols */

const YMD = /^\d{8}$/;

export function isValidYmd(ymd: string): boolean {
  if (!YMD.test(ymd)) return false;
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function contractSymbol(ref: ContractRef): string {
  return ref.kind === "future"
    ? `FUT~${ref.underlying}~${ref.expiry}`
    : `OPT~${ref.underlying}~${ref.expiry}~${ref.right}~${ref.strike}`;
}

/** Splits a contract symbol into its parts, or returns null when it is not one. Checks the shape only. */
export function parseContractSymbol(symbol: string): ContractRef | null {
  if (symbol.length > 80) return null;
  const p = symbol.split("~");
  if (p[0] === "FUT" && p.length === 3) {
    if (!p[1] || !isValidYmd(p[2])) return null;
    return { kind: "future", underlying: p[1], expiry: p[2] };
  }
  if (p[0] === "OPT" && p.length === 5) {
    if (!p[1] || !isValidYmd(p[2]) || (p[3] !== "C" && p[3] !== "P")) return null;
    const strike = Number(p[4]);
    // The canonical text only: no leading zeros, no trailing zeros, at most two decimals.
    if (!Number.isFinite(strike) || strike <= 0 || String(strike) !== p[4] || /\.\d{3,}/.test(p[4])) return null;
    return { kind: "option", underlying: p[1], expiry: p[2], right: p[3], strike };
  }
  return null;
}

export const isContractSymbol = (symbol: string): boolean => symbol.startsWith("OPT~") || symbol.startsWith("FUT~");

/* -------------------------------------------------------------- eligibility */

/** Which market a derivative on this instrument belongs to, or null when it has no contracts here. */
export function derivativeMarket(u: Instrument): DerivMarket | null {
  if (u.class === "equity_in" && u.tradable) return "IN";
  if (u.class === "equity_us" && u.tradable) return "US";
  if (u.class === "index" && (u.ticker === "NIFTY50" || u.ticker === "BANKNIFTY")) return "IN";
  return null;
}

/** Futures exist for Indian underlyings only. US underlyings have options. */
export const supportsFutures = (market: DerivMarket): boolean => market === "IN";

function niceRound(x: number): number {
  const exp = Math.floor(Math.log10(x));
  let best = 1;
  let bestErr = Infinity;
  for (const m of [1, 2, 5, 10]) {
    const c = m * 10 ** exp;
    const err = Math.abs(Math.log(c / x));
    if (err < bestErr) {
      best = c;
      bestErr = err;
    }
  }
  return best;
}

/** Units per lot. India: about 10 lakh rupees of stock or 15 lakh of index per lot. US: 100 shares. */
export function lotSize(u: Instrument, market: DerivMarket): number {
  if (market === "US") return 100;
  const target = u.class === "index" ? 1_500_000 : 1_000_000;
  return Math.max(1, Math.round(niceRound(target / u.demoBase)));
}

/* ------------------------------------------------------------------ expiries */

const pad = (n: number) => String(n).padStart(2, "0");
const ymdOf = (y: number, m: number, d: number) => `${y}${pad(m)}${pad(d)}`;
export const isoOfYmd = (ymd: string) => `${ymd.slice(0, 4)}-${ymd.slice(4, 6)}-${ymd.slice(6, 8)}`;
const calendarOf = (m: DerivMarket): CalendarId => m;

function isTradingDay(market: DerivMarket, y: number, m: number, d: number): boolean {
  const wd = new Date(Date.UTC(y, m - 1, d)).getUTCDay();
  if (wd === 0 || wd === 6) return false;
  return holidayName(calendarOf(market), `${y}-${pad(m)}-${pad(d)}`) === null;
}

/**
 * The monthly expiry for a month. India: the last Tuesday. US: the third Friday. When that day is
 * a market holiday the expiry moves to the previous trading day. Holidays are only known for the
 * years in holidays.ts, so for other years the plain rule applies (see expiryDateKnown).
 */
export function monthlyExpiry(market: DerivMarket, year: number, month: number): string {
  let day: number;
  if (market === "IN") {
    const last = new Date(Date.UTC(year, month, 0));
    day = last.getUTCDate() - ((last.getUTCDay() - 2 + 7) % 7);
  } else {
    const firstWd = new Date(Date.UTC(year, month - 1, 1)).getUTCDay();
    day = 1 + ((5 - firstWd + 7) % 7) + 14;
  }
  let t = Date.UTC(year, month - 1, day);
  for (let i = 0; i < 10; i++) {
    const dt = new Date(t);
    if (isTradingDay(market, dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate())) break;
    t -= 86_400_000;
  }
  const r = new Date(t);
  return ymdOf(r.getUTCFullYear(), r.getUTCMonth() + 1, r.getUTCDate());
}

/** True when the date is the monthly expiry of its own month. Other dates are not listed. */
export function isMonthlyExpiry(market: DerivMarket, ymd: string): boolean {
  if (!isValidYmd(ymd)) return false;
  return monthlyExpiry(market, Number(ymd.slice(0, 4)), Number(ymd.slice(4, 6))) === ymd;
}

/** Whether the holiday list covers this expiry's year. When false the date may be a day late. */
export function expiryDateKnown(market: DerivMarket, ymd: string): boolean {
  return isCovered(calendarOf(market), isoOfYmd(ymd));
}

/** The moment trading in the underlying's cash market ends on the expiry date, in UTC milliseconds. */
export function expiryCloseMs(market: DerivMarket, ymd: string): number {
  const y = Number(ymd.slice(0, 4));
  const m = Number(ymd.slice(4, 6));
  const d = Number(ymd.slice(6, 8));
  if (market === "IN") return Date.UTC(y, m - 1, d, 10, 0); // 15:30 IST
  for (const h of [20, 21]) {
    const t = Date.UTC(y, m - 1, d, h, 0); // 16:00 ET is 20:00 or 21:00 UTC
    const p = localParts(new Date(t), "America/New_York");
    if (p.date === isoOfYmd(ymd) && p.minutes === 16 * 60) return t;
  }
  return Date.UTC(y, m - 1, d, 21, 0);
}

export interface ListedExpiry {
  expiry: string;
  /** False when the holiday list does not cover this year, so the date may be wrong by a day. */
  dateKnown: boolean;
}

/** The next monthly expiries that have not yet closed. */
export function listedExpiries(market: DerivMarket, now: Date, count = 4): ListedExpiry[] {
  const out: ListedExpiry[] = [];
  let y = now.getUTCFullYear();
  let m = now.getUTCMonth() + 1;
  for (let i = 0; i < 24 && out.length < count; i++) {
    const e = monthlyExpiry(market, y, m);
    if (expiryCloseMs(market, e) > now.getTime()) out.push({ expiry: e, dateKnown: expiryDateKnown(market, e) });
    if (++m > 12) {
      m = 1;
      y++;
    }
  }
  return out;
}

/** Whether a contract with this expiry may be opened at this moment: listed, and not past its close. */
export function isOpenableExpiry(market: DerivMarket, ymd: string, now: Date, horizon = 4): boolean {
  return listedExpiries(market, now, horizon).some((e) => e.expiry === ymd);
}

const YEAR_MS = 365 * 86_400_000;
export const yearsBetween = (fromMs: number, toMs: number): number => Math.max(0, (toMs - fromMs) / YEAR_MS);

/* ------------------------------------------------------------------- pricing */

export const MODEL_RATE: Record<DerivMarket, number> = { IN: 0.065, US: 0.045 };

/** Smallest option price step and the lowest price an option quotes at: 0.05 in India, 0.01 in the US. */
export const OPTION_TICK: Record<DerivMarket, number> = { IN: 0.05, US: 0.01 };

/** One fixed volatility per kind of underlying. Real markets quote a different volatility for every strike. */
export function modelVol(u: Instrument): number {
  if (u.class === "index" || u.sector === "ETF") return 0.16;
  return u.class === "equity_in" ? 0.28 : 0.3;
}

export function theoreticalPrice(ref: ContractRef, spot: number, years: number, vol: number, rate: number): number {
  if (ref.kind === "future") return spot * Math.exp(rate * years);
  return bsPrice(ref.right === "C" ? "call" : "put", { spot, strike: ref.strike as number, years, rate, vol });
}

/** What one unit of the contract is worth when it settles, given the underlying's closing price. */
export function settlementValue(ref: ContractRef, settleSpot: number): number {
  if (ref.kind === "future") return settleSpot;
  return ref.right === "C" ? Math.max(settleSpot - (ref.strike as number), 0) : Math.max((ref.strike as number) - settleSpot, 0);
}

/** The model's price for a contract at a given underlying price and time. */
export function contractPrice(ref: ContractRef, u: Instrument, market: DerivMarket, spot: number, atMs: number): number {
  const years = yearsBetween(atMs, expiryCloseMs(market, ref.expiry));
  const theo = theoreticalPrice(ref, spot, years, modelVol(u), MODEL_RATE[market]);
  if (ref.kind === "future") return theo;
  // Options trade in whole ticks and never below one tick, so a far out-of-the-money option cannot be bought for nothing.
  const tick = OPTION_TICK[market];
  return Math.max(tick, Math.round(theo / tick) * tick);
}

/** Does the contract go up when the underlying goes up? Calls and futures do, puts do not. */
const risesWithUnderlying = (ref: ContractRef) => ref.kind === "future" || ref.right === "C";

/**
 * A contract quote built from the underlying's quote. The underlying's high and low become the
 * contract's high and low (swapped for puts). Volume is not modelled.
 */
export function deriveContractQuote(
  symbol: string,
  ref: ContractRef,
  u: Instrument,
  market: DerivMarket,
  uq: Quote,
  marketOpen: boolean,
  marketNote?: string,
): Quote {
  const asOfMs = uq.asOf * 1000;
  const f = (spot: number, atMs = asOfMs) => contractPrice(ref, u, market, spot, atMs);
  const price = f(uq.price);
  const prevClose = f(uq.prevClose, asOfMs - 86_400_000);
  const up = risesWithUnderlying(ref);
  const hi = f(up ? uq.dayHigh : uq.dayLow);
  const lo = f(up ? uq.dayLow : uq.dayHigh);
  return {
    symbol,
    price,
    prevClose,
    change: price - prevClose,
    changePct: prevClose > 0 ? ((price - prevClose) / prevClose) * 100 : 0,
    dayHigh: Math.max(hi, lo, price),
    dayLow: Math.min(hi, lo, price),
    dayOpen: f(uq.dayOpen),
    volume: 0,
    asOf: uq.asOf,
    delayMin: uq.delayMin,
    source: uq.source,
    currency: uq.currency,
    marketOpen,
    ...(marketNote ? { marketNote } : {}),
    underlyingPrice: uq.price,
  };
}

/** Candles for a contract, priced candle by candle from the underlying's candles. */
export function deriveContractCandles(ref: ContractRef, u: Instrument, market: DerivMarket, candles: Candle[]): Candle[] {
  const up = risesWithUnderlying(ref);
  return candles.map((c) => {
    const atMs = c.time * 1000;
    const f = (s: number) => contractPrice(ref, u, market, s, atMs);
    const o = f(c.open);
    const cl = f(c.close);
    const a = f(up ? c.high : c.low);
    const b = f(up ? c.low : c.high);
    return { time: c.time, open: o, high: Math.max(a, b, o, cl), low: Math.min(a, b, o, cl), close: cl, volume: 0 };
  });
}

/* -------------------------------------------------------------------- margin */

const FUTURE_MARGIN = { index: 0.12, stock: 0.18 };

/**
 * Margin to block per unit when a fill opens new exposure, in the contract's currency.
 * Long option: the premium, which is the most you can lose. Short option: the larger of 20 percent
 * of the underlying less the amount it is out of the money, and 10 percent of the underlying.
 * Future: 12 percent of its price for an index, 18 percent for a stock. Rough stand-ins for the
 * exchange's SPAN margin, which is not modelled.
 */
export function marginPerUnit(
  ref: ContractRef,
  u: Instrument,
  side: "buy" | "sell",
  price: number,
  underlyingPrice: number,
): number {
  if (ref.kind === "future") return price * (u.class === "index" ? FUTURE_MARGIN.index : FUTURE_MARGIN.stock);
  if (side === "buy") return price;
  const strike = ref.strike as number;
  const otm = ref.right === "C" ? Math.max(strike - underlyingPrice, 0) : Math.max(underlyingPrice - strike, 0);
  return Math.max(0.2 * underlyingPrice - otm, 0.1 * underlyingPrice);
}

/**
 * Strikes are spaced by a fixed step per underlying, taken from its reference level and not from the
 * live price, so a strike stays valid as the price moves.
 */
export function strikeStepFor(u: Instrument): number {
  return strikeStep(u.demoBase);
}

export function onStrikeGrid(u: Instrument, strike: number): boolean {
  const step = strikeStepFor(u);
  const n = strike / step;
  return strike > 0 && Math.abs(n - Math.round(n)) < 1e-6;
}

/** `each` strikes below and above the one nearest the price, plus that one. */
export function strikeGrid(u: Instrument, spot: number, each = 8): number[] {
  const step = strikeStepFor(u);
  const mid = Math.round(spot / step);
  const digits = step < 1 ? Math.ceil(-Math.log10(step)) + 1 : 0;
  const out: number[] = [];
  for (let k = -each; k <= each; k++) if ((mid + k) * step > 0) out.push(Number(((mid + k) * step).toFixed(digits)));
  return out;
}

/** A strike more than half the underlying's price away is not offered. */
export const STRIKE_BAND = 0.5;
export const strikeWithinBand = (strike: number, spot: number): boolean => Math.abs(strike / spot - 1) <= STRIKE_BAND;

/** Display names, for example "RELIANCE 29 Dec 2026 1500 CE" (India) or "AAPL 18 Dec 2026 200 Call". */
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
export function expiryLabel(ymd: string): string {
  return `${Number(ymd.slice(6, 8))} ${MONTHS[Number(ymd.slice(4, 6)) - 1]} ${ymd.slice(0, 4)}`;
}
export function contractTicker(ref: ContractRef, u: Instrument, market: DerivMarket): string {
  const base = `${u.ticker} ${expiryLabel(ref.expiry)}`;
  if (ref.kind === "future") return `${base} FUT`;
  const right = market === "IN" ? (ref.right === "C" ? "CE" : "PE") : ref.right === "C" ? "Call" : "Put";
  return `${base} ${ref.strike} ${right}`;
}
