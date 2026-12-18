import type { QuoteCurrency, WalletCurrency } from "./market/types";

const SYMBOL: Record<QuoteCurrency, string> = { INR: "₹", USD: "$", JPY: "¥", CAD: "C$", CHF: "CHF ", GBP: "£", AUD: "A$", NZD: "NZ$" };

export const currencySymbol = (c: QuoteCurrency | WalletCurrency): string => SYMBOL[c];

/** Indian digit grouping for rupee wallets (10,00,000), international for everything else. */
const nf = new Map<string, Intl.NumberFormat>();
function formatter(locale: string, min: number, max: number) {
  const key = `${locale}|${min}|${max}`;
  let f = nf.get(key);
  if (!f) nf.set(key, (f = new Intl.NumberFormat(locale, { minimumFractionDigits: min, maximumFractionDigits: max })));
  return f;
}

export function formatPrice(value: number, decimals: number, locale = "en-US"): string {
  if (!Number.isFinite(value)) return "–";
  return formatter(locale, decimals, decimals).format(value);
}

/** Money in the wallet currency, e.g. ₹10,00,000.00 or $100,000.00. Negative values get a leading minus. */
export function formatMoney(value: number, currency: WalletCurrency, opts: { decimals?: number; sign?: boolean } = {}): string {
  if (!Number.isFinite(value)) return "–";
  const d = opts.decimals ?? 2;
  const locale = currency === "INR" ? "en-IN" : "en-US";
  const abs = formatter(locale, d, d).format(Math.abs(value));
  const rounded = Number(Math.abs(value).toFixed(d));
  const sign = value < 0 && rounded !== 0 ? "−" : opts.sign && rounded !== 0 ? "+" : "";
  return `${sign}${currencySymbol(currency)}${abs}`;
}

export function formatPct(value: number, opts: { sign?: boolean } = {}): string {
  if (!Number.isFinite(value)) return "–";
  const r = Number(value.toFixed(2));
  const sign = r < 0 ? "−" : opts.sign !== false && r > 0 ? "+" : "";
  return `${sign}${Math.abs(r).toFixed(2)}%`;
}

/** Quantity without trailing zeros, up to 8 decimals (crypto). */
export function formatQty(value: number): string {
  if (!Number.isFinite(value)) return "–";
  return formatter("en-US", 0, 8).format(value);
}

export const pnlTone = (v: number): "up" | "down" | "flat" => (v > 0 ? "up" : v < 0 ? "down" : "flat");
