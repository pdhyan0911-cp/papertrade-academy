import type { Candle } from "../market/types";
import type { OrderType, Side } from "./rules";

export interface MatchOrder {
  side: Side;
  type: OrderType;
  limitPrice: number | null;
  triggerPrice: number | null;
}

export interface MatchResult {
  fillPrice: number;
  /** True when the fill behaves like a market order, so slippage applies. */
  market: boolean;
}

/** Buy limit fills at the open if it is already at or below the limit, else at the limit once touched. */
function limitFill(side: Side, limit: number, c: Candle): number | null {
  if (side === "buy") {
    if (c.open <= limit) return c.open;
    if (c.low <= limit) return limit;
  } else {
    if (c.open >= limit) return c.open;
    if (c.high >= limit) return limit;
  }
  return null;
}

/** Stop triggers when price reaches the trigger; a gap through it fills at the open. */
function stopTrigger(side: Side, trigger: number, c: Candle): number | null {
  if (side === "buy") {
    if (c.open >= trigger) return c.open;
    if (c.high >= trigger) return trigger;
  } else {
    if (c.open <= trigger) return c.open;
    if (c.low <= trigger) return trigger;
  }
  return null;
}

/**
 * Replays candles in time order and returns the first fill, or null.
 * Candles must be the ones after the order was placed. Replaying from the
 * placement time makes the result independent of how often we poll.
 */
export function matchOrder(order: MatchOrder, candles: Candle[]): MatchResult | null {
  let triggered = false;
  for (const c of candles) {
    switch (order.type) {
      case "market":
        return { fillPrice: c.open, market: true };
      case "limit": {
        const p = limitFill(order.side, order.limitPrice!, c);
        if (p !== null) return { fillPrice: p, market: false };
        break;
      }
      case "stop": {
        const p = stopTrigger(order.side, order.triggerPrice!, c);
        if (p !== null) return { fillPrice: p, market: true };
        break;
      }
      case "stop_limit": {
        if (!triggered) {
          if (stopTrigger(order.side, order.triggerPrice!, c) === null) break;
          triggered = true;
        }
        const p = limitFill(order.side, order.limitPrice!, c);
        if (p !== null) return { fillPrice: p, market: false };
        break;
      }
    }
  }
  return null;
}
