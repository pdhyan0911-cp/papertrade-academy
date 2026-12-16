/**
 * Option pricing and strategy maths for the options explorer.
 * Black-Scholes prices for European options with no dividends. This is a teaching model:
 * real option prices differ (volatility smile, bid-ask spread, dividends, early exercise).
 */

export type OptionType = "call" | "put";
export type LegSide = "buy" | "sell";

const SQRT_2PI = Math.sqrt(2 * Math.PI);

export function normPdf(x: number): number {
  return Math.exp(-0.5 * x * x) / SQRT_2PI;
}

/** Standard normal cumulative distribution (Abramowitz and Stegun 7.1.26, error under 1.5e-7). */
export function normCdf(x: number): number {
  const z = Math.abs(x) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * z);
  const poly = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429))));
  const erf = 1 - poly * Math.exp(-z * z);
  return x >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

export interface Inputs {
  /** Underlying price. */
  spot: number;
  strike: number;
  /** Years to expiry. */
  years: number;
  /** Annual risk-free rate as a fraction, e.g. 0.065. */
  rate: number;
  /** Annual volatility as a fraction, e.g. 0.2. */
  vol: number;
}

export const intrinsic = (type: OptionType, spot: number, strike: number): number =>
  type === "call" ? Math.max(spot - strike, 0) : Math.max(strike - spot, 0);

function d1d2({ spot, strike, years, rate, vol }: Inputs): [number, number] {
  const sd = vol * Math.sqrt(years);
  const d1 = (Math.log(spot / strike) + (rate + (vol * vol) / 2) * years) / sd;
  return [d1, d1 - sd];
}

const expired = (i: Inputs) => !(i.years > 0) || !(i.vol > 0) || !(i.spot > 0) || !(i.strike > 0);

export function price(type: OptionType, i: Inputs): number {
  if (expired(i)) return intrinsic(type, i.spot, i.strike);
  const [d1, d2] = d1d2(i);
  const disc = i.strike * Math.exp(-i.rate * i.years);
  return type === "call" ? i.spot * normCdf(d1) - disc * normCdf(d2) : disc * normCdf(-d2) - i.spot * normCdf(-d1);
}

export interface Greeks {
  delta: number;
  gamma: number;
  /** Change in price per calendar day. Usually negative for a long option. */
  theta: number;
  /** Change in price for a 1 percentage point rise in volatility. */
  vega: number;
}

export function greeks(type: OptionType, i: Inputs): Greeks {
  if (expired(i)) {
    const itm = type === "call" ? i.spot > i.strike : i.spot < i.strike;
    return { delta: itm ? (type === "call" ? 1 : -1) : 0, gamma: 0, theta: 0, vega: 0 };
  }
  const [d1, d2] = d1d2(i);
  const sq = Math.sqrt(i.years);
  const decay = -(i.spot * normPdf(d1) * i.vol) / (2 * sq);
  const carry = i.rate * i.strike * Math.exp(-i.rate * i.years);
  const theta = type === "call" ? decay - carry * normCdf(d2) : decay + carry * normCdf(-d2);
  return {
    delta: type === "call" ? normCdf(d1) : normCdf(d1) - 1,
    gamma: normPdf(d1) / (i.spot * i.vol * sq),
    theta: theta / 365,
    vega: (i.spot * normPdf(d1) * sq) / 100,
  };
}

/** A round step between strikes, about half a percent of the price. */
export function strikeStep(spot: number): number {
  const target = Math.max(spot * 0.005, 1e-6);
  const exp = Math.floor(Math.log10(target));
  const base = 10 ** exp;
  for (const m of [1, 2, 2.5, 5, 10]) if (m * base >= target) return m * base;
  return 10 * base;
}

/** Strikes centred on the nearest step to the price: `each` below and `each` above, plus the centre. */
export function strikesAround(spot: number, each = 10): number[] {
  const step = strikeStep(spot);
  const mid = Math.round(spot / step) * step;
  const digits = step < 1 ? Math.ceil(-Math.log10(step)) + 1 : 0;
  const out: number[] = [];
  for (let k = -each; k <= each; k++) {
    const s = mid + k * step;
    if (s > 0) out.push(Number(s.toFixed(digits)));
  }
  return out;
}

/* ---------------------------------------------------------------- strategies */

export interface Leg {
  type: OptionType;
  side: LegSide;
  strike: number;
  /** Number of units. */
  qty: number;
  /** Price per unit paid (buy) or received (sell). */
  premium: number;
}

const sign = (side: LegSide) => (side === "buy" ? 1 : -1);

/** Profit or loss of the whole position if the underlying ends at `spot` on expiry. */
export function payoffAtExpiry(legs: Leg[], spot: number): number {
  return legs.reduce((sum, l) => sum + sign(l.side) * l.qty * (intrinsic(l.type, spot, l.strike) - l.premium), 0);
}

export interface Analysis {
  /** Null when profit has no upper limit. */
  maxProfit: number | null;
  /** A positive number, or null when the loss has no limit. */
  maxLoss: number | null;
  breakevens: number[];
  /** Positive when you pay to open the position, negative when you receive money. */
  netDebit: number;
}

/**
 * Exact analysis of the expiry payoff. The payoff is a straight line between strikes, so
 * checking the strikes and the ends is enough. Calls bought add upside forever, calls sold
 * add unlimited risk; puts are bounded because a price cannot fall below zero.
 */
export function analyse(legs: Leg[]): Analysis {
  const netDebit = legs.reduce((s, l) => s + sign(l.side) * l.qty * l.premium, 0);
  if (legs.length === 0) return { maxProfit: 0, maxLoss: 0, breakevens: [], netDebit: 0 };

  const points = [0, ...new Set(legs.map((l) => l.strike))].sort((a, b) => a - b);
  const values = points.map((p) => payoffAtExpiry(legs, p));
  const slopeUp = legs.filter((l) => l.type === "call").reduce((s, l) => s + sign(l.side) * l.qty, 0);
  const eps = 1e-9;

  let maxProfit: number | null = Math.max(...values);
  let maxLoss: number | null = -Math.min(...values);
  if (slopeUp > eps) maxProfit = null;
  if (slopeUp < -eps) maxLoss = null;
  if (maxLoss !== null) maxLoss = Math.max(maxLoss, 0);
  if (maxProfit !== null) maxProfit = Math.max(maxProfit, 0);

  const be: number[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [x0, x1, y0, y1] = [points[i], points[i + 1], values[i], values[i + 1]];
    if (Math.abs(y0) < eps) {
      be.push(x0);
    } else if (y0 * y1 < 0) {
      be.push(x0 - (y0 * (x1 - x0)) / (y1 - y0));
    }
  }
  const last = points.length - 1;
  if (Math.abs(values[last]) < eps) be.push(points[last]);
  else if (Math.abs(slopeUp) > eps && values[last] * slopeUp < 0) be.push(points[last] - values[last] / slopeUp);

  const unique = [...new Set(be.filter((x) => x > 0).map((x) => Number(x.toFixed(6))))].sort((a, b) => a - b);
  return { maxProfit, maxLoss, breakevens: unique, netDebit };
}

/** Value of the position today (before expiry), using the model price of each leg. */
export function payoffToday(legs: Leg[], spot: number, years: number, rate: number, vol: number): number {
  return legs.reduce((sum, l) => {
    const v = price(l.type, { spot, strike: l.strike, years, rate, vol });
    return sum + sign(l.side) * l.qty * (v - l.premium);
  }, 0);
}

export type PresetId = "long_call" | "long_put" | "bull_call_spread" | "bear_put_spread" | "long_straddle" | "long_strangle" | "iron_condor" | "short_straddle";

export const PRESETS: PresetId[] = ["long_call", "long_put", "bull_call_spread", "bear_put_spread", "long_straddle", "long_strangle", "iron_condor", "short_straddle"];

/** Strategy legs without premiums: type, side and strike offsets in steps from the centre strike. */
const SHAPES: Record<PresetId, Array<[OptionType, LegSide, number]>> = {
  long_call: [["call", "buy", 0]],
  long_put: [["put", "buy", 0]],
  bull_call_spread: [["call", "buy", 0], ["call", "sell", 2]],
  bear_put_spread: [["put", "buy", 0], ["put", "sell", -2]],
  long_straddle: [["call", "buy", 0], ["put", "buy", 0]],
  long_strangle: [["call", "buy", 1], ["put", "buy", -1]],
  iron_condor: [["put", "buy", -3], ["put", "sell", -1], ["call", "sell", 1], ["call", "buy", 3]],
  short_straddle: [["call", "sell", 0], ["put", "sell", 0]],
};

/** Builds a preset around the strike nearest the price, pricing each leg with the model. */
export function buildPreset(id: PresetId, spot: number, years: number, rate: number, vol: number): Leg[] {
  const step = strikeStep(spot);
  const mid = Math.round(spot / step) * step;
  return SHAPES[id].map(([type, side, off]) => {
    const strike = Number((mid + off * step).toFixed(6));
    return { type, side, strike, qty: 1, premium: price(type, { spot, strike, years, rate, vol }) };
  });
}
