import type { Metadata } from "next";
import Link from "next/link";
import { Contact, ProsePage } from "@/components/site/prose";
import { pageMeta } from "@/lib/seo";
import { OWNER_NAME } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "About PaperTrade Academy",
  description: "What PaperTrade Academy is, how it works, where its prices come from and what it does not do.",
  path: "/about",
});

export default function AboutPage() {
  return (
    <ProsePage
      title="About PaperTrade Academy"
      lead="A free place to practice trading and learn how markets work, using virtual money. It started as a learning project and it is built for complete beginners."
    >
      <h2>What it is</h2>
      <p>
        PaperTrade Academy has two parts. The <Link href="/learn">course</Link> teaches trading from zero to advanced in plain language. The terminal lets you put
        that into practice with a virtual wallet of ₹10,00,000 or $100,000, on real market prices that are delayed. You choose the currency once, when you sign up.
      </p>
      <p>The aim is simple: make your first mistakes where they cost nothing, and find out early how hard consistent trading is.</p>

      <h2>What it is not</h2>
      <ul>
        <li>It is not a broker. You cannot deposit, withdraw or trade real money here, and nothing here connects to a real exchange.</li>
        <li>It does not give investment advice, tips or signals. The lessons explain how things work. They do not tell you what to buy or sell.</li>
        <li>It does not offer prizes or cash rewards.</li>
      </ul>

      <h2>Where the prices come from</h2>
      <p>
        Prices are shown with a delay: 2 minutes for crypto and 15 minutes for everything else. Crypto prices come from Kraken. US stocks, ETFs and forex come
        from Twelve Data, whose free plan has a daily request limit, so a chart can switch to demo data when that limit is reached and back again later. Indian
        stocks, stock indices and most commodities have no free live source yet and show demo data. Demo data is generated and does not follow the real market.
        It is always labelled &ldquo;Demo data&rdquo; on screen.
      </p>

      <h2>Known limits</h2>
      <p>This is a learning tool, not a copy of a professional trading platform. Please know where it differs from the real thing:</p>
      <ul>
        <li>Orders fill in full at the delayed price plus a modelled slippage. Real markets can fill partly, later or not at all.</li>
        <li>
          Dividends, stock splits, circuit limits, partial fills and order-book depth are not modelled. Market holidays are built in only for the NSE in 2026 and the US stock
          exchanges in 2026 and 2027. Holidays for forex and commodities are not modelled.
        </li>
        <li>
          Options and futures use model prices (Black-Scholes and cost of carry at one fixed volatility per underlying), illustrative lot sizes, monthly expiries only, and cash
          settlement at expiry. Margin is a simple percentage rule, not the exchange&apos;s SPAN, and the simulator does not close losing short positions for you.
        </li>
        <li>
          The leaderboard is optional and not tamper-proof: a trader&apos;s number is only as fresh as their last visit, and trading at delayed prices can be exploited. Contests have
          no prizes. Explanations of orders and trades come from fixed rules, not an AI.
        </li>
        <li>Fees and taxes are estimates of typical rates, not the figures from any broker.</li>
        <li>Chart layouts, drawings and your course progress are saved in your browser only, so they do not follow you to another device.</li>
        <li>The menus are available in English and Hindi. The lessons are in English.</li>
      </ul>

      <h2>Who runs this and how to reach us</h2>
      <p>
        {OWNER_NAME ? `PaperTrade Academy is built and run by ${OWNER_NAME}, as an independent project. ` : "PaperTrade Academy is an independent project. "}
        Lessons are written for beginners, checked against how the simulator actually behaves, and corrected when a mistake is found. To report an error, ask a question or give
        feedback, write to <Contact />.
      </p>

      <h2>Read the fine print</h2>
      <p>
        Please read the <Link href="/risk-disclosure">risk disclosure</Link>, the <Link href="/terms">terms of use</Link> and the <Link href="/privacy">privacy policy</Link>.
      </p>
    </ProsePage>
  );
}
