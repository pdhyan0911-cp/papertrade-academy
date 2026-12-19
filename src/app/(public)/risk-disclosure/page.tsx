import type { Metadata } from "next";
import Link from "next/link";
import { ProsePage } from "@/components/site/prose";
import { pageMeta } from "@/lib/seo";
import { LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "Risk disclosure",
  description:
    "Why simulated trading results do not predict real results, and the real risks of trading stocks, crypto, forex and derivatives, including what SEBI's studies found.",
  path: "/risk-disclosure",
});

export default function RiskPage() {
  return (
    <ProsePage
      title="Risk disclosure"
      updated={LEGAL_UPDATED}
      lead="Practice is useful, but a good result on a simulator tells you much less than it feels like. Please read this before you trade real money anywhere."
    >
      <h2>This site is a simulation</h2>
      <p>
        PaperTrade Academy uses virtual money. No order placed here reaches a real market, and nothing here is an offer, a recommendation or advice to buy or sell
        anything. The lessons are education, not advice. We are not a broker, an exchange or an investment adviser.
      </p>

      <h2>Why simulated results do not carry over</h2>
      <ul>
        <li>
          <strong>Nothing is at stake.</strong> Fear and greed change how people trade. Many people who are calm with virtual money act very differently with real money.
        </li>
        <li>
          <strong>Fills are assumed.</strong> The simulator fills your order in full at a delayed price plus a modelled slippage. In a real market your order may fill partly,
          at a worse price, late or not at all, especially in fast markets or thinly traded shares.
        </li>
        <li>
          <strong>Prices are delayed.</strong> Prices are 2 minutes (crypto) or 15 minutes (everything else) behind the market, and may be wrong or missing. When a live source is
          unavailable the site shows labelled demo data that does not follow the real market.
        </li>
        <li>
          <strong>Costs are estimates.</strong> Fees and taxes use approximate rates. Your real costs depend on your broker, your country and your tax position.
        </li>
        <li>
          <strong>Some things are missing.</strong> Dividends, stock splits, circuit limits, auctions, partial fills and order-book depth are not modelled. Market holidays are built in only for the NSE in 2026 and the US stock exchanges in 2026 and 2027. Options and futures use model prices, illustrative lot sizes and cash settlement, so they behave differently from real contracts.
        </li>
        <li>
          <strong>Past results prove little.</strong> A few good weeks on a simulator can be luck. They do not predict future results, real or simulated.
        </li>
      </ul>

      <h2>Most people who trade actively lose money</h2>
      <p>
        SEBI, India&rsquo;s securities regulator, has studied individual traders in equity futures and options (F&amp;O). Its published studies found that about 9 in 10
        individuals lost money in each period examined. Over FY22 to FY24, 93% of individual F&amp;O traders made net losses, adding up to more than ₹1.8 lakh crore, and a
        later study for FY25 found about 91%. Many of the people who lost kept trading. You can read the studies on sebi.gov.in.
      </p>
      <p>
        Studies of retail traders in other countries, and the loss percentages that regulators make providers of leveraged products publish, point the same way. That is why the course on this site spends so
        much time on risk, position size and costs.
      </p>

      <h2>Specific risks of real trading</h2>
      <ul>
        <li>
          <strong>Leverage</strong> multiplies losses as much as gains. With leverage you can lose more than you put in, and a broker can close your position at a loss
          without asking you.
        </li>
        <li>
          <strong>Short selling</strong> has no upper limit on losses, because a price can keep rising.
        </li>
        <li>
          <strong>Options and futures</strong> are complex. Options can expire worthless, and futures can move against you far faster than your margin can cover.
        </li>
        <li>
          <strong>Crypto</strong> is volatile and often lightly regulated. Exchanges can fail or freeze withdrawals, and tax and legal rules vary by country.
        </li>
        <li>
          <strong>Forex</strong> rules differ by country. In India, for example, the RBI allows residents to trade forex online only on recognised exchanges or RBI-authorised
          platforms, and it has warned against unauthorised ones.
        </li>
      </ul>

      <h2>Candlestick patterns and indicators</h2>
      <p>
        The course teaches candlestick patterns and technical indicators because traders talk about them, not because they work reliably. Academic studies are mixed: some found
        small, short-lived effects in particular markets, and later studies often found none, especially after costs. Treat patterns as a way to describe what a chart is doing,
        never as a signal on their own.
      </p>

      <h2>Before you trade real money</h2>
      <ul>
        <li>Only risk money you can afford to lose completely.</li>
        <li>Use a broker regulated in your country. In India, check that a broker or adviser is registered with SEBI.</li>
        <li>Be wary of anyone who promises guaranteed or very high returns, including social media accounts, messaging groups and &ldquo;signal&rdquo; services.</li>
        <li>Understand the tax rules that apply to you.</li>
        <li>If you are unsure, speak to a qualified, registered adviser.</li>
      </ul>

      <p>
        See also the <Link href="/terms">terms of use</Link> and the <Link href="/privacy">privacy policy</Link>.
      </p>
    </ProsePage>
  );
}
