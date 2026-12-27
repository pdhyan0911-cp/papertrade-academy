import { describe, expect, it } from "vitest";
import { noLiveFeed } from "./feeds";
import { getInstrument, INSTRUMENTS } from "./instruments";

describe("noLiveFeed", () => {
  const f = (symbol: string) => noLiveFeed(getInstrument(symbol)!);

  it("is true for Indian stocks, indices and commodities without a feed", () => {
    expect(f("NSE:RELIANCE")).toBe(true);
    expect(f("INDEX:NIFTY50")).toBe(true);
    expect(f("INDEX:SPX")).toBe(true);
    expect(f("COMEX:CRUDEOIL")).toBe(true);
  });

  it("is false where a feed exists", () => {
    expect(f("NASDAQ:AAPL")).toBe(false);
    expect(f("CRYPTO:BTCUSD")).toBe(false);
    expect(f("FX:EURUSD")).toBe(false);
    expect(f("COMEX:GOLD")).toBe(false);
  });

  it("makes contracts follow their underlying", () => {
    const derivs = INSTRUMENTS.filter((i) => i.derivative);
    for (const d of derivs) {
      const u = getInstrument(d.derivative!.underlying)!;
      expect(noLiveFeed(d)).toBe(noLiveFeed(u));
    }
  });
});
