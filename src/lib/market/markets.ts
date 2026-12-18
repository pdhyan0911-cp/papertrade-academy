import type { AssetClass } from "./types";

/** Plain descriptions of each market, shared by the home page, the markets pages and the sitemap. */
export interface MarketInfo {
  slug: string;
  class: Exclude<AssetClass, "index">;
  title: string;
  /** Reads naturally after "Practice" and before "trading". */
  phrase: string;
  /** One line for cards. */
  summary: string;
  hours: string;
  /** What a beginner should know, as short paragraphs. */
  about: string[];
  /** Instruments worth noticing, shown as examples before the full list. */
  watchFor: string;
}

export const MARKETS: MarketInfo[] = [
  {
    slug: "indian-stocks",
    phrase: "Indian stock",
    class: "equity_in",
    title: "Indian stocks",
    summary: "Shares of large companies on the NSE, priced in rupees.",
    hours: "Monday to Friday, 9:15 to 15:30 IST",
    about: [
      "These are shares of companies listed on the National Stock Exchange of India, such as Reliance, TCS and HDFC Bank. Prices are in rupees.",
      "Delivery means you buy and hold. The margin product lets you trade with leverage and sell shares you do not own, within the day: the simulator closes margin positions automatically shortly before the market closes, the way a broker's intraday product does.",
      "Every trade pays brokerage, securities transaction tax, stamp duty, GST and exchange fees at approximate rates, so you see how costs eat into small, frequent trades.",
    ],
    watchFor: "The 2026 NSE holiday list is built in, and the terminal shows the market as closed on those days. NSE had not published its 2027 list when this was written, so holidays from January 2027 are not covered yet.",
  },
  {
    slug: "us-stocks",
    phrase: "US stock",
    class: "equity_us",
    title: "US stocks",
    summary: "Large US companies and popular ETFs on NASDAQ and NYSE, priced in dollars.",
    hours: "Monday to Friday, 9:30 to 16:00 US Eastern time",
    about: [
      "Shares of well-known US companies such as Apple, Microsoft and Nvidia, plus a few index and gold ETFs. Prices are in US dollars.",
      "If your wallet is in rupees, your profit and loss includes the dollar-rupee exchange rate, as it would for a real investor sending money abroad.",
      "The margin product allows short selling and leverage within the day, with positions closed automatically before the close. Sell orders pay the small regulatory fees that US brokers pass on.",
    ],
    watchFor: "US trading hours fall in the evening and night in India. Orders placed outside the session are refused if they are market orders, and wait if they are limit or stop orders.",
  },
  {
    slug: "crypto",
    phrase: "crypto",
    class: "crypto",
    title: "Crypto",
    summary: "Bitcoin, Ethereum and other major coins, around the clock.",
    hours: "24 hours a day, 7 days a week",
    about: [
      "Major coins such as Bitcoin, Ethereum and Solana, quoted in US dollars. The market never closes, and prices are delayed by 2 minutes, the shortest delay on the site.",
      "Crypto moves faster and further than most shares, so a position size that feels small can swing your balance sharply in a day. That is a good thing to learn about with virtual money.",
      "Trades pay a taker fee of 0.1% in the simulator. Real fees, taxes and legal status differ by exchange and by country, so check the rules where you live before ever trading for real.",
    ],
    watchFor: "Real crypto exchanges can pause withdrawals, delist coins or fail. None of that is simulated here.",
  },
  {
    slug: "forex",
    phrase: "forex",
    class: "forex",
    title: "Forex",
    summary: "The seven major pairs, sixteen cross pairs such as EUR/GBP and GBP/JPY, and four rupee pairs, on margin.",
    hours: "Continuous from Sunday 17:00 to Friday 17:00 US Eastern time",
    about: [
      "A currency pair shows how much of one currency buys one unit of another. EUR/USD at 1.10 means one euro costs 1.10 dollars. You profit if you were right about the direction.",
      "The seven major pairs all include the US dollar. Cross pairs such as EUR/GBP, GBP/JPY and AUD/NZD do not, and they usually cost more to trade because their spreads are wider.",
      "Forex is traded on margin only in this simulator, with leverage up to 20 times. Leverage multiplies losses exactly as much as gains, which is why many retail forex traders lose money quickly.",
      "There is no brokerage line on a forex trade. The cost is the spread, the gap between the buying and selling price, which the simulator applies as slippage on market orders.",
    ],
    watchFor: "In India, the RBI allows residents to trade forex online only on recognised exchanges or RBI-authorised platforms, and it has warned against unauthorised forex platforms. Rules differ by country, so check them before ever trading for real.",
  },
  {
    slug: "commodities",
    phrase: "commodity",
    class: "commodity",
    title: "Commodities",
    summary: "Gold, silver, crude oil, natural gas and copper, on margin.",
    hours: "Sunday 18:00 to Friday 17:00 US Eastern time, with a daily break from 17:00 to 18:00",
    about: [
      "Raw materials such as gold, silver, crude oil, Brent oil, natural gas and copper, priced in US dollars like the futures contracts they follow.",
      "Commodities trade on margin only here, with leverage up to 10 times and a small clearing fee. Oil and gas prices can jump on news about supply, so they are a useful place to practice placing a stop-loss.",
      "Real futures contracts expire and have fixed lot sizes. This simulator shows a continuous price and lets you trade in small steps, which is simpler than the real thing.",
    ],
    watchFor: "Expiry, rollover and contract sizes are not modelled.",
  },
];

export function getMarket(slug: string): MarketInfo | undefined {
  return MARKETS.find((m) => m.slug === slug);
}
