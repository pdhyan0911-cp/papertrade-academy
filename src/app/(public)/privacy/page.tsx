import type { Metadata } from "next";
import Link from "next/link";
import { Contact, ProsePage } from "@/components/site/prose";
import { pageMeta } from "@/lib/seo";
import { ADSENSE_CLIENT, LEGAL_UPDATED } from "@/lib/site";

export const metadata: Metadata = pageMeta({
  title: "Privacy policy",
  description: "What personal data PaperTrade Academy collects, why, who handles it, and how you can delete it.",
  path: "/privacy",
});

export default function PrivacyPage() {
  return (
    <ProsePage
      title="Privacy policy"
      updated={LEGAL_UPDATED}
      lead="We collect as little as the site needs to work. This page says what that is, who handles it and how to delete it."
    >
      <h2>What we collect</h2>
      <ul>
        <li>
          <strong>Account details:</strong> your email address and a display name. If you sign in with email and password, your password is handled by our sign-in
          provider and stored only in hashed form. If you use Google sign-in, Google tells us your email address and name.
        </li>
        <li>
          <strong>Choices you make at sign-up:</strong> your wallet currency, your language setting, and the times you confirmed you are 18 or over and accepted the terms.
        </li>
        <li>
          <strong>Your paper trading activity:</strong> orders, positions, trades, watchlists and your virtual balance. This is the core of the service.
        </li>
        <li>
          <strong>Technical data:</strong> our hosting provider keeps standard server logs, such as IP address, browser type and the pages requested, for security and to keep the
          site running. We also keep short-lived counters to limit how often one person can call the site.
        </li>
      </ul>

      <h2>What stays on your device</h2>
      <p>
        Your theme, language, chart layouts, drawings, last selected instrument and course progress are saved in your browser&rsquo;s local storage. We do not receive them. They
        are removed if you clear your browser data.
      </p>

      <h2>Cookies and tracking</h2>
      {ADSENSE_CLIENT ? (
        <>
          <p>
            The terminal and your account use only the cookies needed to keep you signed in. The site does not use analytics tools. Fonts are served from our own site, not from a
            font provider.
          </p>
          <p>
            Our public learning pages (the lessons, the candlestick library and the market guides) show ads served by Google AdSense. Google and its advertising partners may use
            cookies or similar technology to show and measure ads, including ads based on your earlier visits to this and other sites. Where the law requires it, for example in the
            European Economic Area, the United Kingdom and Switzerland, a consent message asks for your choice first, and you can change it later. You can manage how Google
            personalises ads at <a href="https://adssettings.google.com">adssettings.google.com</a>, and read how Google uses data from sites that use its services at{" "}
            <a href="https://policies.google.com/technologies/partner-sites">policies.google.com/technologies/partner-sites</a>. No ads are shown in the terminal, on sign-in
            pages or on these legal pages.
          </p>
        </>
      ) : (
        <p>
          We use only the cookies needed to keep you signed in. We do not use advertising cookies, and the site does not currently use analytics or tracking tools. Fonts are
          served from our own site, not from a font provider.
        </p>
      )}

      <h2>Why we use your data</h2>
      <p>
        To create your account, run your virtual portfolio, keep the service secure, prevent abuse and fix problems. We do not sell your data or use it for advertising. Your
        orders, positions, balance and trading history are private to you.
      </p>

      <h2>The leaderboard</h2>
      <p>
        The leaderboard is off until you turn it on from the Leaderboard page, and you can turn it off at any time. While it is on, other signed-in traders can see your display
        name, your return in percent, your wallet currency, how many trades you made, how many times you reset your account, and when your number was last updated. Your profile
        page also shows your win rate on closed trades, the month you joined and how many people follow you. If you join a contest, your standing in it is shown the same way.
        We never show your email address, balance, holdings or orders, and there are no messages or posts. The names are chosen by users and are not moderated, so pick one you
        are happy to have shown, and do not use your real name. Turning the leaderboard off hides you at once. Deleting your account removes your entries, follows and contest results.
      </p>

      <h2>Who handles your data</h2>
      <ul>
        <li>Supabase provides sign-in and the database that stores your account and trading activity.</li>
        <li>Vercel hosts the website and keeps server logs.</li>
        <li>Google handles sign-in only if you choose to sign in with Google.</li>
        <li>
          Kraken, Twelve Data and Yahoo Finance supply market prices. Our server requests those prices, not your browser, so these providers do not receive your IP address or account details.
        </li>
      </ul>
      <p>
        These providers may store data on servers outside your country. We share personal data with others only where the law requires it.
      </p>

      <h2>How long we keep it</h2>
      <p>
        We keep your data until you delete your account. Backups held by our database provider may keep copies for a limited time after deletion under their own schedule.
      </p>

      <h2>Your choices and rights</h2>
      <ul>
        <li>
          <strong>Delete everything:</strong> open the terminal, choose the Funds tab and use &ldquo;Delete my account and data&rdquo;. It removes your trading history and your login.
        </li>
        <li>
          <strong>Reset only your balance:</strong> use &ldquo;Reset account&rdquo; in the same place.
        </li>
        <li>
          <strong>Access or correct your data, or ask a question:</strong> email <Contact />. Depending on where you live, laws such as India&rsquo;s Digital Personal Data Protection
          Act, 2023 or the EU and UK GDPR may give you further rights, and you may also complain to your local data protection authority.
        </li>
      </ul>

      <h2>Age</h2>
      <p>
        The site is for people aged 18 and over. We do not knowingly collect data from anyone younger. If we learn that we have, we will delete it.
      </p>

      <h2>Security</h2>
      <p>
        The site uses encrypted connections, keeps passwords hashed, and limits access to account data. No system is perfectly secure, so please use a strong, unique password.
      </p>

      <h2>Changes</h2>
      <p>
        If this policy changes, we will update the date above. See also the <Link href="/terms">terms of use</Link> and the <Link href="/risk-disclosure">risk disclosure</Link>.
      </p>
    </ProsePage>
  );
}
