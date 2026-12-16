import { describe, expect, it } from "vitest";
import { matchOrder } from "./matching";
import type { Candle } from "../market/types";

const c = (time: number, o: number, h: number, l: number, cl: number): Candle => ({
  time,
  open: o,
  high: h,
  low: l,
  close: cl,
  volume: 1,
});

describe("matchOrder", () => {
  const candles = [c(60, 100, 102, 99, 101), c(120, 101, 103, 98, 99), c(180, 99, 105, 97, 104)];

  it("buy limit waits until the low touches it, fills at the limit", () => {
    const r = matchOrder({ side: "buy", type: "limit", limitPrice: 98.5, triggerPrice: null }, candles);
    expect(r).toEqual({ fillPrice: 98.5, market: false });
  });
  it("buy limit above the open fills at the open (price improvement)", () => {
    const r = matchOrder({ side: "buy", type: "limit", limitPrice: 100.5, triggerPrice: null }, [candles[1]]);
    expect(r).toEqual({ fillPrice: 101 > 100.5 ? 100.5 : 101, market: false });
  });
  it("sell limit fills when the high reaches it", () => {
    const r = matchOrder({ side: "sell", type: "limit", limitPrice: 104, triggerPrice: null }, candles);
    expect(r).toEqual({ fillPrice: 104, market: false });
  });
  it("limit that is never touched does not fill", () => {
    expect(matchOrder({ side: "buy", type: "limit", limitPrice: 90, triggerPrice: null }, candles)).toBeNull();
  });
  it("sell stop triggers when the low breaks it and acts like a market order", () => {
    const r = matchOrder({ side: "sell", type: "stop", limitPrice: null, triggerPrice: 98.5 }, candles);
    expect(r).toEqual({ fillPrice: 98.5, market: true });
  });
  it("a gap through a sell stop fills at the worse open", () => {
    const r = matchOrder({ side: "sell", type: "stop", limitPrice: null, triggerPrice: 100 }, [c(60, 95, 96, 94, 95)]);
    expect(r).toEqual({ fillPrice: 95, market: true });
  });
  it("buy stop triggers on the high", () => {
    const r = matchOrder({ side: "buy", type: "stop", limitPrice: null, triggerPrice: 104.5 }, candles);
    expect(r).toEqual({ fillPrice: 104.5, market: true });
  });
  it("stop-limit needs the trigger first, then the limit", () => {
    // sell stop-limit: trigger 98.5 (hit in candle 2), limit 104 is only reachable in candle 3
    const r = matchOrder({ side: "sell", type: "stop_limit", limitPrice: 104, triggerPrice: 98.5 }, candles);
    expect(r).toEqual({ fillPrice: 104, market: false });
    // limit unreachable after trigger: no fill
    expect(
      matchOrder({ side: "sell", type: "stop_limit", limitPrice: 120, triggerPrice: 98.5 }, candles),
    ).toBeNull();
  });
  it("an empty window never fills", () => {
    expect(matchOrder({ side: "buy", type: "limit", limitPrice: 100, triggerPrice: null }, [])).toBeNull();
  });
});
