import type { Metadata } from "next";
import Link from "next/link";
import { Contact, ProsePage } from "@/components/site/prose";
import { pageMeta } from "@/lib/seo";
import { LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "Terms of use",
  description: "The rules for using PaperTrade Academy, a free trading simulator and course that uses virtual money only.",
  path: "/terms",
});

export default function TermsPage() {
  return (
    <ProsePage
      title="Terms of use"
      updated={LEGAL_UPDATED}
      lead="These terms apply when you use PaperTrade Academy. By creating an account or using the site you agree to them. If you do not agree, please do not use the site."
    >
      <h2>1. What the service is</h2>
      <p>
        PaperTrade Academy is an educational trading simulator and course. All money, orders, positions and balances on the site are virtual. Nothing you do here is a real
        trade, and no real money can be deposited, won, lost or withdrawn. We are not a broker, an exchange, an investment adviser or a financial institution.
      </p>

      <h2>2. Who can use it</h2>
      <p>
        You must be at least 18 years old. You confirm this when you sign up. If you are under 18, or under the age of majority where you live, you may not create an account.
      </p>

      <h2>3. Your account</h2>
      <ul>
        <li>Give accurate sign-up details and keep your login private. You are responsible for what happens under your account.</li>
        <li>You choose your wallet currency, US dollars or Indian rupees, when you sign up. It cannot be changed afterwards.</li>
        <li>You can reset your virtual balance or delete your account at any time from the Funds tab of the terminal.</li>
        <li>We may suspend or remove an account that breaks these terms or puts the service at risk.</li>
      </ul>

      <h2>4. Virtual money has no value</h2>
      <p>
        Virtual balances, profits and rankings have no cash value. They cannot be exchanged, transferred or redeemed. We do not offer prizes or cash rewards.
      </p>

      <h2>5. Prices, data and accuracy</h2>
      <p>
        Prices come from third-party public data sources and are delayed. They may be inaccurate, late or unavailable. When a live source fails, the site shows demo data and
        labels it. The way the simulator fills orders and charges fees is a simplification. We do not promise that any price, fee, calculation or lesson is correct, complete
        or up to date. Please read the <Link href="/risk-disclosure">risk disclosure</Link>.
      </p>

      <h2>6. No advice</h2>
      <p>
        Everything on the site is for education. Nothing is investment, tax, legal or financial advice, or a recommendation to buy or sell anything. Do your own research and
        speak to a registered adviser before making real financial decisions. Results in the simulator do not predict results in real markets.
      </p>

      <h2>7. Acceptable use</h2>
      <p>You agree not to:</p>
      <ul>
        <li>attack, overload, probe or try to break into the site or other people&rsquo;s accounts;</li>
        <li>use bots, scrapers or scripts to place orders or collect data at a volume that affects other users;</li>
        <li>get around rate limits, trading rules or other limits built into the site;</li>
        <li>use the site to advertise, to promote a trading service, or to mislead anyone about real trading;</li>
        <li>copy the site&rsquo;s lessons or software in bulk to republish them.</li>
      </ul>

      <h2>8. Our content</h2>
      <p>
        The lessons, text, design and software of the site belong to the site&rsquo;s owner unless stated otherwise, and all rights are reserved. You may read and use them for your
        own learning. Market data belongs to its providers.
      </p>

      <h2>9. The service may change</h2>
      <p>
        The site is free and provided &ldquo;as is&rdquo; and &ldquo;as available&rdquo;. We may change it, pause it, reset data or shut it down at any time, and we do not promise
        it will always be online or free of mistakes.
      </p>

      <h2>10. Limit of liability</h2>
      <p>
        To the extent the law allows, we are not liable for any loss or damage that comes from using or not being able to use the site, including any decision you make about
        real money. Nothing in these terms limits liability that cannot be limited by law.
      </p>

      <h2>11. Ending your use</h2>
      <p>
        You can stop using the site and delete your account whenever you like. We may end or restrict access as described above. Sections that by their nature should continue
        after that, such as 6, 8 and 10, continue.
      </p>

      <h2>12. Changes to these terms</h2>
      <p>
        We may update these terms. The date at the top shows the latest version. If you keep using the site after a change, you accept the new terms.
      </p>

      <h2>13. Governing law and contact</h2>
      <p>
        These terms are governed by the laws of India. Questions about them can be sent to <Contact />.
      </p>
    </ProsePage>
  );
}
