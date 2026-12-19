/**
 * Plain-language explanations for beginners, produced by fixed rules. This is not an AI model: the same
 * input always gives the same text, and each rule matches a message the simulator itself produces.
 */

export type RejectionCode =
  | "market_closed"
  | "funds"
  | "no_holdings"
  | "already_closed"
  | "price_band"
  | "trigger"
  | "stop_limit"
  | "bracket"
  | "product"
  | "quantity"
  | "contract_expired"
  | "strike_far"
  | "need_price"
  | "other_leg"
  | "you_cancelled"
  | "order_expired"
  | "squared_off"
  | "contract_settled";

/** Each rule matches the message text the engine writes into `reject_reason`. Order matters: first match wins. */
const RULES: Array<[RegExp, RejectionCode]> = [
  [/^market is closed/i, "market_closed"],
  [/insufficient funds/i, "funds"],
  [/do not hold enough to sell|insufficient holdings to sell/i, "no_holdings"],
  [/position already closed/i, "already_closed"],
  [/more than 50% away from the last price/i, "price_band"],
  [/trigger must be (below|above)/i, "trigger"],
  [/limit must be at or (below|above) the trigger/i, "stop_limit"],
  [/other bracket leg executed/i, "other_leg"],
  [/bracket|target and stop-loss|the target must be/i, "bracket"],
  [/trades on margin only|does not support this product/i, "product"],
  [/whole number of lots|multiple of/i, "quantity"],
  [/contract has expired|not listed yet/i, "contract_expired"],
  [/strike is more than 50%/i, "strike_far"],
  [/enter a (limit|trigger) price/i, "need_price"],
  [/^cancelled by you/i, "you_cancelled"],
  [/^expired\.?$/i, "order_expired"],
  [/position squared off/i, "squared_off"],
  [/contract expired/i, "contract_settled"],
];

/** The explanation code for an order's reason text, or null when no rule matches (the raw reason is still shown). */
export function explainRejection(reason: string | null | undefined): RejectionCode | null {
  if (!reason) return null;
  for (const [re, code] of RULES) if (re.test(reason)) return code;
  return null;
}

export type TradeKind = "opened" | "won" | "lost" | "flat";

export interface TradeExplanation {
  kind: TradeKind;
  /** Profit or loss on the closed part, before fees. Zero when the trade only opened or added to a position. */
  gross: number;
  fees: number;
  /** Gross result minus this trade's fees. */
  net: number;
}

/** Splits a fill into what it did to the position and what it cost. Fees are charged on every fill. */
export function explainTrade(t: { realizedPnl: number; fees: number }): TradeExplanation {
  const gross = t.realizedPnl;
  const fees = t.fees;
  const net = gross - fees;
  const rounded = Math.round(gross * 100) / 100;
  const kind: TradeKind = rounded === 0 ? "opened" : net > 0 ? "won" : net < 0 ? "lost" : "flat";
  return { kind, gross, fees, net };
}

/** True when a profit before fees turned into a loss after them, a common surprise for small trades. */
export function feesTurnedLoss(e: TradeExplanation): boolean {
  return e.kind === "lost" && e.gross > 0;
}
