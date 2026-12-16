import { describe, expect, it } from "vitest";
import { PRESETS, analyse, buildPreset, greeks, intrinsic, normCdf, payoffAtExpiry, payoffToday, price, strikeStep, strikesAround, type Leg } from "./options";

const base = { spot: 100, strike: 100, years: 1, rate: 0.05, vol: 0.2 };

describe("normCdf", () => {
  it("matches known values", () => {
    expect(normCdf(0)).toBeCloseTo(0.5, 7);
    expect(normCdf(1)).toBeCloseTo(0.8413447, 6);
    expect(normCdf(-1.96)).toBeCloseTo(0.0249979, 6);
    expect(normCdf(8)).toBeCloseTo(1, 9);
    expect(normCdf(-8)).toBeCloseTo(0, 9);
  });
  it("is symmetric", () => {
    for (const x of [0.1, 0.7, 1.5, 3]) expect(normCdf(x) + normCdf(-x)).toBeCloseTo(1, 9);
  });
});

describe("price", () => {
  it("matches the textbook example (S=K=100, T=1, r=5%, vol=20%)", () => {
    expect(price("call", base)).toBeCloseTo(10.4506, 3);
    expect(price("put", base)).toBeCloseTo(5.5735, 3);
  });
  it("obeys put-call parity across strikes and expiries", () => {
    for (const strike of [80, 100, 125]) {
      for (const years of [0.05, 0.5, 2]) {
        const i = { ...base, strike, years };
        const parity = price("call", i) - price("put", i);
        expect(parity).toBeCloseTo(i.spot - i.strike * Math.exp(-i.rate * i.years), 6);
      }
    }
  });
  it("is never below intrinsic value for a call, and rises with volatility", () => {
    const lowVol = price("call", { ...base, strike: 90, vol: 0.1 });
    const highVol = price("call", { ...base, strike: 90, vol: 0.4 });
    expect(lowVol).toBeGreaterThanOrEqual(10);
    expect(highVol).toBeGreaterThan(lowVol);
  });
  it("falls back to intrinsic value at or past expiry, with no volatility, or with bad inputs", () => {
    expect(price("call", { ...base, spot: 110, years: 0 })).toBe(10);
    expect(price("put", { ...base, spot: 110, years: 0 })).toBe(0);
    expect(price("put", { ...base, spot: 90, vol: 0 })).toBe(10);
    expect(price("call", { ...base, spot: 0 })).toBe(0);
  });
});

describe("greeks", () => {
  it("has call delta between 0 and 1, put delta between -1 and 0, and put delta = call delta - 1", () => {
    for (const strike of [70, 100, 140]) {
      const c = greeks("call", { ...base, strike });
      const p = greeks("put", { ...base, strike });
      expect(c.delta).toBeGreaterThan(0);
      expect(c.delta).toBeLessThan(1);
      expect(p.delta).toBeGreaterThan(-1);
      expect(p.delta).toBeLessThan(0);
      expect(p.delta).toBeCloseTo(c.delta - 1, 9);
    }
  });
  it("has equal gamma and vega for a call and a put, both positive", () => {
    const c = greeks("call", base);
    const p = greeks("put", base);
    expect(c.gamma).toBeCloseTo(p.gamma, 12);
    expect(c.vega).toBeCloseTo(p.vega, 12);
    expect(c.gamma).toBeGreaterThan(0);
    expect(c.vega).toBeGreaterThan(0);
  });
  it("loses value to time: at-the-money call theta is negative", () => {
    expect(greeks("call", base).theta).toBeLessThan(0);
  });
  it("agrees with finite differences", () => {
    const h = 0.01;
    const up = price("call", { ...base, spot: 100 + h });
    const dn = price("call", { ...base, spot: 100 - h });
    expect(greeks("call", base).delta).toBeCloseTo((up - dn) / (2 * h), 4);
    const v1 = price("call", { ...base, vol: 0.21 });
    const v0 = price("call", { ...base, vol: 0.2 });
    expect(greeks("call", base).vega).toBeCloseTo(v1 - v0, 2);
    const t1 = price("call", { ...base, years: 1 - 1 / 365 });
    expect(greeks("call", base).theta).toBeCloseTo(t1 - price("call", base), 2);
  });
});

describe("strikes", () => {
  it("uses round steps near half a percent of the price", () => {
    expect(strikeStep(24000)).toBe(200);
    expect(strikeStep(100)).toBe(0.5);
    expect(strikeStep(1700)).toBe(10);
    expect(strikeStep(0.5)).toBeCloseTo(0.0025, 10);
  });
  it("centres 21 strikes on the price, in order, all positive", () => {
    const k = strikesAround(293.4);
    expect(k).toHaveLength(21);
    expect([...k].sort((a, b) => a - b)).toEqual(k);
    expect(Math.abs(k[10] - 293.4)).toBeLessThanOrEqual(strikeStep(293.4) / 2 + 1e-9);
    expect(k.every((s) => s > 0)).toBe(true);
  });
});

const leg = (type: Leg["type"], side: Leg["side"], strike: number, premium: number, qty = 1): Leg => ({ type, side, strike, premium, qty });

describe("payoff and analysis", () => {
  it("long call: loss capped at the premium, profit unlimited, one breakeven", () => {
    const a = analyse([leg("call", "buy", 100, 5)]);
    expect(a.maxLoss).toBe(5);
    expect(a.maxProfit).toBeNull();
    expect(a.breakevens).toEqual([105]);
    expect(a.netDebit).toBe(5);
    expect(payoffAtExpiry([leg("call", "buy", 100, 5)], 120)).toBe(15);
  });
  it("long put: profit capped because the price cannot go below zero", () => {
    const a = analyse([leg("put", "buy", 100, 4)]);
    expect(a.maxLoss).toBe(4);
    expect(a.maxProfit).toBe(96);
    expect(a.breakevens).toEqual([96]);
  });
  it("bull call spread: both sides capped, one breakeven", () => {
    const a = analyse([leg("call", "buy", 100, 6), leg("call", "sell", 110, 2)]);
    expect(a.maxLoss).toBe(4);
    expect(a.maxProfit).toBe(6);
    expect(a.breakevens).toEqual([104]);
    expect(a.netDebit).toBe(4);
  });
  it("short straddle: unlimited loss, profit capped at the premium, two breakevens", () => {
    const a = analyse([leg("call", "sell", 100, 5), leg("put", "sell", 100, 4)]);
    expect(a.maxLoss).toBeNull();
    expect(a.maxProfit).toBe(9);
    expect(a.breakevens).toEqual([91, 109]);
    expect(a.netDebit).toBe(-9);
  });
  it("long straddle: two breakevens, loss capped at the premium paid", () => {
    const a = analyse([leg("call", "buy", 100, 5), leg("put", "buy", 100, 4)]);
    expect(a.maxLoss).toBe(9);
    expect(a.maxProfit).toBeNull();
    expect(a.breakevens).toEqual([91, 109]);
  });
  it("iron condor: bounded both ways, with two breakevens", () => {
    const legs = [leg("put", "buy", 90, 1), leg("put", "sell", 95, 2.5), leg("call", "sell", 105, 2.5), leg("call", "buy", 110, 1)];
    const a = analyse(legs);
    expect(a.maxProfit).toBe(3);
    expect(a.maxLoss).toBe(2);
    expect(a.breakevens).toEqual([92, 108]);
  });
  it("scales with quantity and handles an empty position", () => {
    expect(analyse([leg("call", "buy", 100, 5, 3)]).maxLoss).toBe(15);
    expect(analyse([])).toEqual({ maxProfit: 0, maxLoss: 0, breakevens: [], netDebit: 0 });
  });
  it("a call bought and an equal call sold at the same strike cancel out", () => {
    const a = analyse([leg("call", "buy", 100, 5), leg("call", "sell", 100, 5)]);
    expect(a.maxProfit).toBe(0);
    expect(a.maxLoss).toBe(0);
  });
  it("breakevens really are break even", () => {
    const legs = [leg("put", "buy", 90, 1), leg("put", "sell", 95, 2.5), leg("call", "sell", 105, 2.5), leg("call", "buy", 110, 1)];
    for (const x of analyse(legs).breakevens) expect(payoffAtExpiry(legs, x)).toBeCloseTo(0, 6);
  });
});

describe("presets", () => {
  it("every preset builds priced legs and its analysis matches brute force over a price grid", () => {
    for (const id of PRESETS) {
      const legs = buildPreset(id, 24000, 30 / 365, 0.065, 0.15);
      expect(legs.length).toBeGreaterThan(0);
      for (const l of legs) {
        expect(l.premium).toBeGreaterThan(0);
        expect(l.strike).toBeGreaterThan(0);
      }
      const a = analyse(legs);
      let best = -Infinity;
      let worst = Infinity;
      for (let s = 0; s <= 80000; s += 25) {
        const v = payoffAtExpiry(legs, s);
        best = Math.max(best, v);
        worst = Math.min(worst, v);
      }
      if (a.maxProfit !== null) expect(best).toBeCloseTo(a.maxProfit, 4);
      else expect(best).toBeGreaterThan(1000);
      if (a.maxLoss !== null) expect(-worst).toBeCloseTo(a.maxLoss, 4);
      else expect(-worst).toBeGreaterThan(1000);
    }
  });
  it("a long straddle costs more than a strangle and a spread costs less than the long option alone", () => {
    const cost = (id: Parameters<typeof buildPreset>[0]) => analyse(buildPreset(id, 24000, 30 / 365, 0.065, 0.15)).netDebit;
    expect(cost("long_straddle")).toBeGreaterThan(cost("long_strangle"));
    expect(cost("bull_call_spread")).toBeLessThan(cost("long_call"));
    expect(cost("iron_condor")).toBeLessThan(0); // a credit
    expect(cost("short_straddle")).toBeLessThan(0);
  });
  it("today's curve sits above the expiry curve for a long option (time value) and meets it at expiry", () => {
    const legs = buildPreset("long_call", 100, 0.25, 0.05, 0.2);
    const today = payoffToday(legs, 100, 0.25, 0.05, 0.2);
    expect(today).toBeCloseTo(0, 9); // just opened: value equals premium paid
    expect(payoffToday(legs, 100, 0.25, 0.05, 0.2)).toBeGreaterThan(payoffAtExpiry(legs, 100));
    expect(payoffToday(legs, 120, 0, 0.05, 0.2)).toBeCloseTo(payoffAtExpiry(legs, 120), 9);
  });
  it("intrinsic helper", () => {
    expect(intrinsic("call", 110, 100)).toBe(10);
    expect(intrinsic("put", 110, 100)).toBe(0);
  });
});
