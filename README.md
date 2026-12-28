# PaperTrade Academy

A free paper-trading simulator and trading course for beginners. Virtual money only (USD 100,000 or INR 10,00,000), delayed real prices, no real orders anywhere. Built as a portfolio and learning project. **Not investment advice. 18+ only.**

## What is in it

- Trading terminal: watchlist, market / limit / stop / stop-limit / bracket orders, positions, holdings, trade history, funds, leverage and short selling, brokerage and tax estimates, slippage, margin checks, market hours and holidays.
- Charts: 7 chart types, 45 indicators, 8 drawing tools, optional candlestick-pattern markers.
- Course: 31 original lessons in 6 levels, 24 candlestick patterns, quizzes and a pattern practice mode.
- Price alerts with in-app notifications, trade analytics, screener and heatmap, economic calendar and announcements, forex session clock.
- Options and futures: options on Indian and US underlyings and futures on Indian underlyings, tradable at model prices (Black-Scholes and cost of carry) with lot-based orders, margin blocking, India and US fees and cash settlement at expiry. Plus the option-chain and strategy-payoff explorer.
- Opt-in leaderboard, follows and weekly and monthly contests (no prizes), and rule-based explanations of rejected orders and closed trades.
- 139 instruments (133 tradable): Indian and US stocks, crypto, forex majors, crosses and INR pairs, commodities, index levels. English and Hindi UI, dark and light themes.

## What is not built

Dividends and stock splits, circuit limits, auctions, partial fills, order-book depth, weekly option expiries, exchange SPAN margin, automatic margin calls, real lot sizes, holidays for forex and commodities, Indian holidays for 2027 (NSE has not published them), free-text social features. The explanations are fixed rules, not an AI. Hindi covers the interface only; lessons and legal pages are English. Prices fall back to labelled demo data when a feed fails (see "Price data").

## Run it on your computer (no accounts needed)

```bash
npm install
ALLOW_DEV_MODE=1 MARKET_DATA_MODE=demo npm run dev
```

Open http://localhost:3000. Without Supabase settings the app uses a built-in email and password login and a local database folder. This mode is for development only.

## Deploy for free (about 30 minutes)

1. **Supabase**: create a free project. Copy the project URL, the anon key, the service-role key (Project Settings, API) and the **Transaction pooler** connection string (Connect). Under Authentication, URL Configuration, set Site URL to your site address and add `https://YOUR-SITE/auth/callback` to Redirect URLs. For Google login, enable the Google provider and paste a Google OAuth client ID and secret. The database tables are created automatically on first use.
2. **Vercel**: Add New, Project, import this GitHub repository. Add the variables from `.env.example` in Environment Variables, then deploy. Open `/api/health` on your site. It should say `"database": true` and `"accountDeletion": "full"`.
   **No GitHub?** Unzip the project on your computer, install Node.js, open a terminal in the folder and run `npx vercel` (sign in when asked). Add the environment variables in the Vercel dashboard (Project, Settings, Environment Variables), then run `npx vercel --prod`. The scheduler in step 3 needs the code on GitHub, or any other free service that calls `/api/cron/process` every 5 minutes with the header `Authorization: Bearer YOUR_CRON_SECRET`.
3. **Scheduler** (fills limit and stop orders and fires alerts while nobody is logged in): open the Supabase dashboard, SQL Editor, paste `supabase/scheduler.sql` after replacing the two placeholders (your `CRON_SECRET` from Vercel and your site address), and run it. It calls the site every 5 minutes from inside the database, for free. To confirm it works, run the two check lines at the bottom of that file and look for status 200. The workflow in `.github/workflows/scheduler.yml` is an alternative that you can run by hand; its 5-minute schedule is switched off because GitHub delays and eventually pauses scheduled jobs.
4. Set `NEXT_PUBLIC_CONTACT_EMAIL`, then have a lawyer review `/terms`, `/privacy` and `/risk-disclosure` before you share the site widely. They are plain-language drafts, not legal advice.

Never paste secret keys into chat, issues or code. Put them only in Vercel and GitHub secrets.

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

## Search and ads

- **Search engines**: the site ships a sitemap, `robots.txt`, `llms.txt` (a plain-text map for AI assistants), canonical links, share images and structured data (Article, Course, breadcrumbs). After you deploy, open Google Search Console, add your site (a domain you own verifies by DNS; a `.vercel.app` address verifies with the HTML tag value in `NEXT_PUBLIC_GSC_VERIFICATION`), then submit `/sitemap.xml`. Indexing takes days to weeks. A new site will not rank for a hard phrase like "paper trading" for a long time, so expect your own name and long, specific questions (for example a candlestick pattern name) to show up first. Nobody can guarantee a place in AI answers; being indexed, clear and factual is what helps.
- **Google AdSense is OFF by default.** With `NEXT_PUBLIC_ADSENSE_CLIENT` empty, no ad code loads anywhere. Before you turn it on, know three things:
  1. AdSense will not approve a `*.vercel.app` address. You need a domain you own (a `.com` is about $10 a year).
  2. Vercel's free Hobby plan is for non-commercial use, and ads are commercial. Ads need Vercel Pro (about $20 a month) or another host that allows them.
  3. New sites are often refused for "low value content" or for being too new. There is no guarantee, and a small site earns very little. Reapply after improving the site, no sooner than the weeks Google suggests.
  When approved: set `NEXT_PUBLIC_ADSENSE_CLIENT` to your `ca-pub-...` ID in Vercel and redeploy. That adds the verification tag, serves `/ads.txt`, loads ads only on lessons, pattern pages and market guides (never the terminal, sign-in or legal pages) and switches on the ad section of the privacy policy. In AdSense, Privacy and messaging, turn on Google's free consent message for the EEA, UK and Switzerland.

## Price data

| Market | Source | Notes |
|---|---|---|
| Crypto | Kraken public API | Real, 2 minutes delayed, no key |
| US stocks, ETFs, forex | Twelve Data free plan | Needs `TWELVEDATA_API_KEY`. 8 requests a minute, 800 a day, personal non-commercial use. Answers are cached for minutes. Gold and silver are tried and may be refused by the plan. |
| Indian stocks, indices, other commodities | none that works | Yahoo's unofficial feed answers HTTP 429 to Vercel and GitHub servers, so these show labelled demo data. It may work from a home connection. Real NSE data is a paid product. |

`/api/health` shows the last error of each real feed. Before adding a paid feed, check its licence allows showing prices on a public site.

## Known limits

- Vercel Hobby is for non-commercial use.
- The rate limiter is in memory, so it is per serverless instance.
- The database connection accepts Supabase's certificate without pinning it.
- Chart layouts, drawings, the selected instrument and learning progress live in the browser (localStorage), not the account.
- Orders fill in full at the delayed price plus slippage, so the leaderboard is not tamper-proof. A trader's return is the value saved at their last visit, so it can be stale.
- Option and future prices are model prices with one fixed volatility per underlying. Lot sizes are illustrative. Contracts are cash-settled at the underlying's closing price, even Indian stock contracts that settle by delivery for real. Indian 2027 expiry dates are estimates.
- Short options and futures can lose more than the margin blocked, and the simulator does not close them for you.
- Contests are saved by the scheduler a few minutes after they end, so the final number can differ slightly from the exact end time.
- Forex has no swap or rollover, units are not standard lots, and the demo cross rates are independent random walks.
- Magic-link and Google sign-in were not tested against a real Supabase project.
