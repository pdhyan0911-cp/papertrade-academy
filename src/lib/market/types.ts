export type AssetClass = "equity_in" | "equity_us" | "crypto" | "forex" | "commodity" | "index" | "option" | "future";
export type Exchange =
  | "NSE"
  | "NASDAQ"
  | "NYSE"
  | "CRYPTO"
  | "FX"
  | "NSE-CDS"
  | "NSE-FO"
  | "COMEX"
  | "INDEX-IN"
  | "INDEX-US";
export type QuoteCurrency = "INR" | "USD" | "JPY" | "CAD" | "CHF" | "GBP" | "AUD" | "NZD";
export type WalletCurrency = "USD" | "INR";

export interface Instrument {
  /** Unique id used in the database and APIs, e.g. "NSE:RELIANCE". */
  symbol: string;
  /** URL-safe id for public pages, e.g. "nse-reliance". */
  slug: string;
  ticker: string;
  name: string;
  class: AssetClass;
  exchange: Exchange;
  quoteCurrency: QuoteCurrency;
  sector?: string;
  provider: { yahoo?: string; kraken?: string; twelve?: string };
  /** Starting level for the labelled demo-data generator only. */
  demoBase: number;
  tradable: boolean;
  /** Price decimals to display. */
  decimals: number;
  /** Smallest allowed quantity step. */
  qtyStep: number;
  /** Multiplies the class half-spread. Forex cross pairs are costlier to trade than the majors. */
  spreadMult?: number;
  /** Set on simulated options and futures: what the contract is made of. */
  derivative?: import("./derivatives").DerivativeSpec;
}

export type Interval = "1m" | "5m" | "15m" | "30m" | "1h" | "4h" | "1d" | "1w";

export const INTERVAL_SECONDS: Record<Interval, number> = {
  "1m": 60,
  "5m": 300,
  "15m": 900,
  "30m": 1800,
  "1h": 3600,
  "4h": 14400,
  "1d": 86400,
  "1w": 604800,
};

export interface Candle {
  /** Candle open time, unix seconds. */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

export type DataSource = "kraken" | "twelvedata" | "yahoo" | "demo";

export interface Quote {
  symbol: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  dayHigh: number;
  dayLow: number;
  dayOpen: number;
  volume: number;
  /** Unix seconds of the (delayed) market data this price reflects. */
  asOf: number;
  delayMin: number;
  source: DataSource;
  currency: QuoteCurrency;
  marketOpen: boolean;
  /** Why the market is closed (a holiday name) or an early-close notice. */
  marketNote?: string;
  /** Contracts only: the underlying's price this quote was modelled from. */
  underlyingPrice?: number;
}

export interface MarketStatus {
  open: boolean;
  /** Short reason code: "open", "closed", "weekend", "break", "holiday". */
  state: "open" | "closed" | "weekend" | "break" | "holiday";
  exchangeTime: string;
  /** Holiday name, or a note such as an early close. */
  note?: string;
}
