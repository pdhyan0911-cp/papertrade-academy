import { describe, expect, it } from "vitest";
import { formatMoney, formatPct, formatPrice, formatQty, pnlTone } from "./format";

describe("formatMoney", () => {
  it("groups rupees the Indian way and dollars the international way", () => {
    expect(formatMoney(1000000, "INR")).toBe("₹10,00,000.00");
    expect(formatMoney(100000, "USD")).toBe("$100,000.00");
  });
  it("shows a real minus sign and optional plus", () => {
    expect(formatMoney(-1234.5, "USD")).toBe("−$1,234.50");
    expect(formatMoney(1234.5, "USD", { sign: true })).toBe("+$1,234.50");
  });
  it("never shows -0 or +0", () => {
    expect(formatMoney(-0.001, "USD")).toBe("$0.00");
    expect(formatMoney(0.001, "USD", { sign: true })).toBe("$0.00");
    expect(formatMoney(-0, "INR")).toBe("₹0.00");
  });
  it("copes with bad input", () => {
    expect(formatMoney(Number.NaN, "USD")).toBe("–");
    expect(formatMoney(Infinity, "USD")).toBe("–");
  });
});

describe("other formats", () => {
  it("formats percentages", () => {
    expect(formatPct(1.234)).toBe("+1.23%");
    expect(formatPct(-0.5)).toBe("−0.50%");
    expect(formatPct(0)).toBe("0.00%");
    expect(formatPct(-0.001)).toBe("0.00%");
    expect(formatPct(2, { sign: false })).toBe("2.00%");
  });
  it("formats prices to the instrument's decimals", () => {
    expect(formatPrice(1234.5, 2)).toBe("1,234.50");
    expect(formatPrice(1.08123, 5)).toBe("1.08123");
    expect(formatPrice(Number.NaN, 2)).toBe("–");
  });
  it("formats quantities without trailing zeros", () => {
    expect(formatQty(10)).toBe("10");
    expect(formatQty(0.12500000)).toBe("0.125");
    expect(formatQty(1000000)).toBe("1,000,000");
  });
  it("classifies profit and loss", () => {
    expect([pnlTone(5), pnlTone(-5), pnlTone(0)]).toEqual(["up", "down", "flat"]);
  });
});
