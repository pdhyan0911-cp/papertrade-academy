import { getInstrument } from "./instruments";
import type { Instrument } from "./types";

/**
 * True for markets that have no free live price feed at all, so demo data there is the normal state,
 * not a temporary miss. Contracts follow the market of their underlying.
 */
export function noLiveFeed(inst: Instrument): boolean {
  const base = inst.derivative ? (getInstrument(inst.derivative.underlying) ?? inst) : inst;
  if (base.class === "equity_in" || base.class === "index") return true;
  if (base.class === "commodity") return !base.provider.twelve;
  return false;
}
