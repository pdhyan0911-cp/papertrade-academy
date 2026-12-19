import { describe, expect, it } from "vitest";
import { explainRejection, explainTrade, feesTurnedLoss } from "./explain";

describe("explainRejection", () => {
  it.each([
    ["Market is closed. Market orders only work during trading hours.", "market_closed"],
    ["Insufficient funds for this order.", "funds"],
    ["Insufficient funds", "funds"],
    ["You do not hold enough to sell. Delivery positions cannot be shorted.", "no_holdings"],
    ["Insufficient holdings to sell", "no_holdings"],
    ["Position already closed", "already_closed"],
    ["Price is more than 50% away from the last price.", "price_band"],
    ["A sell stop-loss trigger must be below the last price.", "trigger"],
    ["A buy stop trigger must be above the last price.", "trigger"],
    ["For a sell stop-limit, the limit must be at or below the trigger.", "stop_limit"],
    ["Bracket orders need the margin product.", "bracket"],
    ["A bracket order starts with a market or limit order.", "bracket"],
    ["For a buy, the target must be above and the stop-loss below the entry price.", "bracket"],
    ["Enter target and stop-loss prices.", "bracket"],
    ["NIFTY50 trades on margin only.", "product"],
    ["Quantity must be a whole number of lots. One lot is 50.", "quantity"],
    ["Quantity must be a multiple of 0.01.", "quantity"],
    ["This contract has expired or is not listed yet.", "contract_expired"],
    ["That strike is more than 50% away from the current price. Pick a strike closer to it.", "strike_far"],
    ["Enter a limit price above zero.", "need_price"],
    ["Enter a trigger price above zero.", "need_price"],
    ["Other bracket leg executed", "other_leg"],
    ["Cancelled by you", "you_cancelled"],
    ["Expired", "order_expired"],
    ["Position squared off", "squared_off"],
    ["The contract expired", "contract_settled"],
  ])("%s -> %s", (text, code) => {
    expect(explainRejection(text)).toBe(code);
  });
  it("returns null for empty or unknown reasons", () => {
    expect(explainRejection(null)).toBeNull();
    expect(explainRejection("")).toBeNull();
    expect(explainRejection("Something nobody wrote a rule for")).toBeNull();
  });
  it("does not mistake a price-band message for a trigger message", () => {
    expect(explainRejection("Price is more than 50% away from the last price.")).not.toBe("trigger");
  });
});

describe("explainTrade", () => {
  it("calls a fill with no realised result an opening trade", () => {
    expect(explainTrade({ realizedPnl: 0, fees: 12.5 })).toEqual({ kind: "opened", gross: 0, fees: 12.5, net: -12.5 });
  });
  it("splits profit before and after fees", () => {
    const e = explainTrade({ realizedPnl: 500, fees: 20 });
    expect(e).toMatchObject({ kind: "won", gross: 500, net: 480 });
    expect(feesTurnedLoss(e)).toBe(false);
  });
  it("flags a profit that fees turned into a loss", () => {
    const e = explainTrade({ realizedPnl: 10, fees: 25 });
    expect(e).toMatchObject({ kind: "lost", net: -15 });
    expect(feesTurnedLoss(e)).toBe(true);
  });
  it("a plain loss is not a fee loss", () => {
    const e = explainTrade({ realizedPnl: -300, fees: 20 });
    expect(e.kind).toBe("lost");
    expect(feesTurnedLoss(e)).toBe(false);
  });
  it("treats a result that exactly cancels the fees as flat", () => {
    expect(explainTrade({ realizedPnl: 20, fees: 20 }).kind).toBe("flat");
  });
  it("ignores sub-cent noise when deciding that a fill only opened a position", () => {
    expect(explainTrade({ realizedPnl: 0.001, fees: 1 }).kind).toBe("opened");
  });
});
