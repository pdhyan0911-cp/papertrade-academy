import { getDb } from "../db";
import { getCloseOn, getFxRates, getQuote, getVisibleMinuteCandles } from "../market/service";
import type { Ctx, MarketPort } from "./engine";

/** The production market port: real (delayed) quotes from the market service. */
export const liveMarket: MarketPort = {
  getQuote,
  getMinuteCandles: getVisibleMinuteCandles,
  getFxRates,
  getCloseOn,
  now: () => new Date(),
};

export async function liveCtx(): Promise<Ctx> {
  return { db: await getDb(), market: liveMarket };
}
