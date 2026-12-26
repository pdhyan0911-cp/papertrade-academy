import {
  contractTicker,
  derivativeMarket,
  isContractSymbol,
  isMonthlyExpiry,
  lotSize,
  onStrikeGrid,
  parseContractSymbol,
  supportsFutures,
} from "./derivatives";
import type { AssetClass, Exchange, Instrument, QuoteCurrency } from "./types";

function slugify(symbol: string): string {
  return symbol.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

function make(
  symbol: string,
  ticker: string,
  name: string,
  cls: AssetClass,
  exchange: Exchange,
  quoteCurrency: QuoteCurrency,
  demoBase: number,
  extra: Partial<Instrument> = {},
): Instrument {
  return {
    symbol,
    slug: slugify(symbol),
    ticker,
    name,
    class: cls,
    exchange,
    quoteCurrency,
    provider: {},
    demoBase,
    tradable: cls !== "index",
    decimals: demoBase >= 100 ? 2 : demoBase >= 1 ? 3 : 6,
    qtyStep: 1,
    ...extra,
  };
}

const nse = (t: string, name: string, sector: string, base: number, yahoo?: string) =>
  make(`NSE:${t}`, t, name, "equity_in", "NSE", "INR", base, {
    sector,
    decimals: 2,
    provider: { yahoo: yahoo ?? `${t}.NS` },
  });

const us = (t: string, name: string, sector: string, base: number, exchange: Exchange = "NASDAQ", yahoo?: string) =>
  make(`${exchange}:${t}`, t, name, "equity_us", exchange, "USD", base, {
    sector,
    decimals: 2,
    // Twelve Data writes share classes with a dot (BRK.B), Yahoo with a dash (BRK-B).
    provider: { yahoo: yahoo ?? t, twelve: (yahoo ?? t).replace(/-/g, ".") },
  });

const coin = (t: string, name: string, kraken: string, base: number) =>
  make(`CRYPTO:${t}USD`, `${t}/USD`, name, "crypto", "CRYPTO", "USD", base, {
    sector: "Crypto",
    provider: { kraken },
    qtyStep: base >= 10000 ? 0.0001 : base >= 100 ? 0.001 : base >= 1 ? 0.01 : 1,
    decimals: base >= 100 ? 2 : base >= 1 ? 4 : 7,
  });

const fx = (
  pair: string,
  name: string,
  quote: QuoteCurrency,
  base: number,
  exchange: Exchange = "FX",
  sector = exchange === "NSE-CDS" ? "Forex INR" : "Forex majors",
) =>
  make(`FX:${pair}`, `${pair.slice(0, 3)}/${pair.slice(3)}`, name, "forex", exchange, quote, base, {
    sector,
    provider: { yahoo: `${pair}=X`, twelve: `${pair.slice(0, 3)}/${pair.slice(3)}` },
    decimals: quote === "JPY" || pair.endsWith("INR") ? 3 : 5,
    qtyStep: 1000,
  });

/** A cross pair has no dollar leg. Its spread is wider than a major's, so it costs more to trade. */
const fxCross = (pair: string, name: string, quote: QuoteCurrency, base: number) => {
  const i = fx(pair, name, quote, base, "FX", "Forex crosses");
  i.spreadMult = CROSS_SPREAD_MULT;
  return i;
};
export const CROSS_SPREAD_MULT = 1.75;

const comm = (t: string, name: string, yahoo: string, base: number, twelve?: string) =>
  make(`COMEX:${t}`, t, name, "commodity", "COMEX", "USD", base, {
    sector: "Commodities",
    provider: { yahoo, ...(twelve ? { twelve } : {}) },
    decimals: 2,
  });

const idx = (t: string, name: string, yahoo: string, base: number, exchange: Exchange, cur: QuoteCurrency) =>
  make(`INDEX:${t}`, t, name, "index", exchange, cur, base, {
    sector: "Indices",
    provider: { yahoo },
    decimals: 2,
    tradable: false,
  });

export const INSTRUMENTS: Instrument[] = [
  // Indices (view only)
  idx("NIFTY50", "Nifty 50", "^NSEI", 24500, "INDEX-IN", "INR"),
  idx("SENSEX", "BSE Sensex", "^BSESN", 80500, "INDEX-IN", "INR"),
  idx("BANKNIFTY", "Nifty Bank", "^NSEBANK", 53000, "INDEX-IN", "INR"),
  idx("SPX", "S&P 500", "^GSPC", 6800, "INDEX-US", "USD"),
  idx("NDX", "Nasdaq Composite", "^IXIC", 23000, "INDEX-US", "USD"),
  idx("DJI", "Dow Jones Industrial Average", "^DJI", 47000, "INDEX-US", "USD"),

  // NSE large caps
  nse("RELIANCE", "Reliance Industries", "Energy", 1450),
  nse("TCS", "Tata Consultancy Services", "IT", 3200),
  nse("HDFCBANK", "HDFC Bank", "Banking", 1000),
  nse("ICICIBANK", "ICICI Bank", "Banking", 1400),
  nse("INFY", "Infosys", "IT", 1550),
  nse("HINDUNILVR", "Hindustan Unilever", "FMCG", 2400),
  nse("ITC", "ITC", "FMCG", 420),
  nse("SBIN", "State Bank of India", "Banking", 850),
  nse("BHARTIARTL", "Bharti Airtel", "Telecom", 1900),
  nse("KOTAKBANK", "Kotak Mahindra Bank", "Banking", 2100),
  nse("LT", "Larsen & Toubro", "Infrastructure", 3600),
  nse("AXISBANK", "Axis Bank", "Banking", 1150),
  nse("ASIANPAINT", "Asian Paints", "Consumer", 2500),
  nse("MARUTI", "Maruti Suzuki", "Auto", 12500),
  nse("SUNPHARMA", "Sun Pharmaceutical", "Pharma", 1700),
  nse("TITAN", "Titan Company", "Consumer", 3600),
  nse("ULTRACEMCO", "UltraTech Cement", "Materials", 12000),
  nse("BAJFINANCE", "Bajaj Finance", "Financials", 1000),
  nse("NESTLEIND", "Nestle India", "FMCG", 1250),
  nse("WIPRO", "Wipro", "IT", 260),
  nse("ONGC", "Oil and Natural Gas Corporation", "Energy", 240),
  nse("NTPC", "NTPC", "Utilities", 340),
  nse("POWERGRID", "Power Grid Corporation", "Utilities", 290),
  nse("M&M", "Mahindra & Mahindra", "Auto", 3200, "M&M.NS"),
  nse("TATASTEEL", "Tata Steel", "Materials", 170),
  nse("JSWSTEEL", "JSW Steel", "Materials", 1100),
  nse("ADANIENT", "Adani Enterprises", "Conglomerate", 2400),
  nse("ADANIPORTS", "Adani Ports", "Infrastructure", 1400),
  nse("COALINDIA", "Coal India", "Energy", 400),
  nse("HCLTECH", "HCL Technologies", "IT", 1600),
  nse("TECHM", "Tech Mahindra", "IT", 1600),
  nse("BAJAJFINSV", "Bajaj Finserv", "Financials", 2000),
  nse("DRREDDY", "Dr. Reddy's Laboratories", "Pharma", 1250),
  nse("CIPLA", "Cipla", "Pharma", 1500),
  nse("EICHERMOT", "Eicher Motors", "Auto", 6800),
  nse("GRASIM", "Grasim Industries", "Materials", 2800),
  nse("HEROMOTOCO", "Hero MotoCorp", "Auto", 5000),
  nse("HINDALCO", "Hindalco Industries", "Materials", 750),
  nse("INDUSINDBK", "IndusInd Bank", "Banking", 800),
  nse("BRITANNIA", "Britannia Industries", "FMCG", 5800),
  nse("APOLLOHOSP", "Apollo Hospitals", "Healthcare", 7500),
  nse("BPCL", "Bharat Petroleum", "Energy", 330),
  nse("DIVISLAB", "Divi's Laboratories", "Pharma", 6200),
  nse("TATACONSUM", "Tata Consumer Products", "FMCG", 1100),
  nse("SBILIFE", "SBI Life Insurance", "Financials", 1900),
  nse("HDFCLIFE", "HDFC Life Insurance", "Financials", 750),
  nse("TRENT", "Trent", "Consumer", 4500),
  nse("SHRIRAMFIN", "Shriram Finance", "Financials", 650),
  nse("BAJAJ-AUTO", "Bajaj Auto", "Auto", 9000, "BAJAJ-AUTO.NS"),

  // US stocks and ETFs
  us("AAPL", "Apple", "Technology", 270),
  us("MSFT", "Microsoft", "Technology", 480),
  us("GOOGL", "Alphabet (Class A)", "Technology", 300),
  us("AMZN", "Amazon", "Consumer", 230),
  us("NVDA", "NVIDIA", "Technology", 180),
  us("META", "Meta Platforms", "Technology", 650),
  us("TSLA", "Tesla", "Auto", 420),
  us("NFLX", "Netflix", "Media", 1100),
  us("AMD", "Advanced Micro Devices", "Technology", 220),
  us("INTC", "Intel", "Technology", 38),
  us("ADBE", "Adobe", "Technology", 350),
  us("CSCO", "Cisco Systems", "Technology", 75),
  us("PYPL", "PayPal", "Financials", 70),
  us("COST", "Costco", "Consumer", 900),
  us("PEP", "PepsiCo", "Consumer", 145),
  us("BRK-B", "Berkshire Hathaway (Class B)", "Financials", 500, "NYSE", "BRK-B"),
  us("JPM", "JPMorgan Chase", "Financials", 300, "NYSE"),
  us("V", "Visa", "Financials", 340, "NYSE"),
  us("MA", "Mastercard", "Financials", 570, "NYSE"),
  us("BAC", "Bank of America", "Financials", 52, "NYSE"),
  us("UNH", "UnitedHealth Group", "Healthcare", 330, "NYSE"),
  us("JNJ", "Johnson & Johnson", "Healthcare", 190, "NYSE"),
  us("XOM", "Exxon Mobil", "Energy", 115, "NYSE"),
  us("WMT", "Walmart", "Consumer", 100, "NYSE"),
  us("PG", "Procter & Gamble", "Consumer", 150, "NYSE"),
  us("HD", "Home Depot", "Consumer", 380, "NYSE"),
  us("KO", "Coca-Cola", "Consumer", 70, "NYSE"),
  us("DIS", "Walt Disney", "Media", 110, "NYSE"),
  us("CRM", "Salesforce", "Technology", 250, "NYSE"),
  us("ORCL", "Oracle", "Technology", 220, "NYSE"),
  us("SPY", "SPDR S&P 500 ETF", "ETF", 680, "NYSE"),
  us("VOO", "Vanguard S&P 500 ETF", "ETF", 625, "NYSE"),
  us("QQQ", "Invesco QQQ Trust", "ETF", 620),
  us("DIA", "SPDR Dow Jones ETF", "ETF", 480, "NYSE"),
  us("IWM", "iShares Russell 2000 ETF", "ETF", 250, "NYSE"),
  us("GLD", "SPDR Gold Shares", "ETF", 380, "NYSE"),

  // Crypto (Kraken pairs)
  coin("BTC", "Bitcoin", "XBTUSD", 95000),
  coin("ETH", "Ethereum", "ETHUSD", 3300),
  coin("SOL", "Solana", "SOLUSD", 140),
  coin("XRP", "XRP", "XRPUSD", 2.1),
  coin("ADA", "Cardano", "ADAUSD", 0.65),
  coin("DOGE", "Dogecoin", "XDGUSD", 0.2),
  coin("DOT", "Polkadot", "DOTUSD", 3),
  coin("LINK", "Chainlink", "LINKUSD", 14),
  coin("LTC", "Litecoin", "LTCUSD", 85),
  coin("AVAX", "Avalanche", "AVAXUSD", 20),
  coin("BCH", "Bitcoin Cash", "BCHUSD", 480),
  coin("ATOM", "Cosmos", "ATOMUSD", 3.5),
  coin("UNI", "Uniswap", "UNIUSD", 6),
  coin("XLM", "Stellar", "XLMUSD", 0.28),
  coin("AAVE", "Aave", "AAVEUSD", 170),

  // Forex
  fx("EURUSD", "Euro / US Dollar", "USD", 1.16),
  fx("GBPUSD", "British Pound / US Dollar", "USD", 1.33),
  fx("AUDUSD", "Australian Dollar / US Dollar", "USD", 0.66),
  fx("NZDUSD", "New Zealand Dollar / US Dollar", "USD", 0.58),
  fx("USDJPY", "US Dollar / Japanese Yen", "JPY", 155),
  fx("USDCAD", "US Dollar / Canadian Dollar", "CAD", 1.39),
  fx("USDCHF", "US Dollar / Swiss Franc", "CHF", 0.8),
  // Crosses: starting levels follow from the majors above (for example EUR/GBP = EUR/USD / GBP/USD).
  fxCross("EURGBP", "Euro / British Pound", "GBP", 0.872),
  fxCross("EURJPY", "Euro / Japanese Yen", "JPY", 179.8),
  fxCross("EURCHF", "Euro / Swiss Franc", "CHF", 0.928),
  fxCross("EURAUD", "Euro / Australian Dollar", "AUD", 1.758),
  fxCross("EURCAD", "Euro / Canadian Dollar", "CAD", 1.612),
  fxCross("GBPJPY", "British Pound / Japanese Yen", "JPY", 206.2),
  fxCross("GBPCHF", "British Pound / Swiss Franc", "CHF", 1.064),
  fxCross("GBPAUD", "British Pound / Australian Dollar", "AUD", 2.015),
  fxCross("GBPCAD", "British Pound / Canadian Dollar", "CAD", 1.849),
  fxCross("AUDJPY", "Australian Dollar / Japanese Yen", "JPY", 102.3),
  fxCross("AUDCAD", "Australian Dollar / Canadian Dollar", "CAD", 0.917),
  fxCross("AUDCHF", "Australian Dollar / Swiss Franc", "CHF", 0.528),
  fxCross("AUDNZD", "Australian Dollar / New Zealand Dollar", "NZD", 1.138),
  fxCross("NZDJPY", "New Zealand Dollar / Japanese Yen", "JPY", 89.9),
  fxCross("CADJPY", "Canadian Dollar / Japanese Yen", "JPY", 111.5),
  fxCross("CHFJPY", "Swiss Franc / Japanese Yen", "JPY", 193.8),
  fx("USDINR", "US Dollar / Indian Rupee", "INR", 89, "NSE-CDS"),
  fx("EURINR", "Euro / Indian Rupee", "INR", 103, "NSE-CDS"),
  fx("GBPINR", "British Pound / Indian Rupee", "INR", 118, "NSE-CDS"),
  fx("JPYINR", "Japanese Yen / Indian Rupee", "INR", 0.57, "NSE-CDS"),

  // Commodities (futures prices)
  comm("GOLD", "Gold", "GC=F", 4200, "XAU/USD"),
  comm("SILVER", "Silver", "SI=F", 52, "XAG/USD"),
  comm("CRUDEOIL", "Crude Oil WTI", "CL=F", 58),
  comm("BRENT", "Brent Crude Oil", "BZ=F", 62),
  comm("NATGAS", "Natural Gas", "NG=F", 4.5),
  comm("COPPER", "Copper", "HG=F", 5.2),
];

const BY_SYMBOL = new Map(INSTRUMENTS.map((i) => [i.symbol, i]));
const BY_SLUG = new Map(INSTRUMENTS.map((i) => [i.slug, i]));

const CONTRACTS = new Map<string, Instrument | null>();

/** Builds the instrument for an option or future from its symbol, or null when the contract cannot exist. */
function contractInstrument(symbol: string): Instrument | null {
  const ref = parseContractSymbol(symbol);
  if (!ref) return null;
  const u = BY_SYMBOL.get(ref.underlying);
  const market = u ? derivativeMarket(u) : null;
  if (!u || !market) return null;
  if (ref.kind === "future" && !supportsFutures(market)) return null;
  if (!isMonthlyExpiry(market, ref.expiry)) return null;
  if (ref.kind === "option" && !onStrikeGrid(u, ref.strike as number)) return null;
  const lot = lotSize(u, market);
  const exchange: Exchange = market === "IN" ? "NSE-FO" : u.exchange === "NYSE" ? "NYSE" : "NASDAQ";
  return {
    symbol,
    slug: slugify(symbol),
    ticker: contractTicker(ref, u, market),
    name: `${u.name} ${ref.kind === "future" ? "future" : ref.right === "C" ? "call option" : "put option"}`,
    class: ref.kind,
    exchange,
    quoteCurrency: u.quoteCurrency,
    sector: u.ticker,
    provider: {},
    demoBase: u.demoBase,
    tradable: true,
    decimals: 2,
    qtyStep: lot,
    derivative: { ...ref, lot, market },
  };
}

export function getInstrument(symbol: string): Instrument | undefined {
  const listed = BY_SYMBOL.get(symbol);
  if (listed) return listed;
  if (!isContractSymbol(symbol)) return undefined;
  if (!CONTRACTS.has(symbol)) {
    if (CONTRACTS.size > 5000) CONTRACTS.clear();
    CONTRACTS.set(symbol, contractInstrument(symbol));
  }
  return CONTRACTS.get(symbol) ?? undefined;
}

export function getInstrumentBySlug(slug: string): Instrument | undefined {
  return BY_SLUG.get(slug);
}

export function searchInstruments(query: string, limit = 20, tradableOnly = false): Instrument[] {
  const q = query.trim().toLowerCase();
  const pool = tradableOnly ? INSTRUMENTS.filter((i) => i.tradable) : INSTRUMENTS;
  if (!q) return pool.slice(0, limit);
  const scored: Array<{ inst: Instrument; score: number }> = [];
  for (const inst of pool) {
    const ticker = inst.ticker.toLowerCase();
    const name = inst.name.toLowerCase();
    // "EUR/USD", "eur usd" and "eurusd" should all find the same pair.
    const tickerKey = ticker.replace(/[^a-z0-9]/g, "");
    const qKey = q.replace(/[^a-z0-9]/g, "");
    let score = 0;
    if (ticker === q || (qKey && tickerKey === qKey)) score = 100;
    else if (name === q) score = 95;
    else if (ticker.startsWith(q) || (qKey && tickerKey.startsWith(qKey))) score = 80;
    else if (name.startsWith(q)) score = 70;
    else if (name.split(/\s+/).some((w) => w.startsWith(q))) score = 55;
    else if (ticker.includes(q) || name.includes(q)) score = 40;
    if (score > 0) scored.push({ inst, score });
  }
  // Higher score first; on ties the shorter name is the closer match ("Bitcoin" before "Bitcoin Cash").
  scored.sort(
    (a, b) =>
      b.score - a.score ||
      a.inst.name.length - b.inst.name.length ||
      a.inst.ticker.localeCompare(b.inst.ticker),
  );
  return scored.slice(0, limit).map((s) => s.inst);
}

export const DEFAULT_WATCHLIST = [
  "NSE:RELIANCE",
  "NSE:TCS",
  "NSE:HDFCBANK",
  "NSE:INFY",
  "NSE:SBIN",
  "NASDAQ:AAPL",
  "NASDAQ:NVDA",
  "NASDAQ:TSLA",
  "CRYPTO:BTCUSD",
  "CRYPTO:ETHUSD",
  "FX:EURUSD",
  "FX:USDINR",
  "COMEX:GOLD",
];

export const HEADER_INDICES = ["INDEX:NIFTY50", "INDEX:SENSEX", "INDEX:SPX", "INDEX:NDX"];

export const CLASS_LABEL: Record<AssetClass, string> = {
  equity_in: "Indian stocks",
  equity_us: "US stocks",
  crypto: "Crypto",
  forex: "Forex",
  commodity: "Commodities",
  index: "Indices",
  option: "Options",
  future: "Futures",
};
