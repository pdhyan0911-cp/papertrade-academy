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

Dividends and stock splits, circuit limits, auctions, partial fills, order-book depth, weekly option expiries, exchange SPAN margin, automatic margin calls, real lot sizes, holidays for forex and commodities, Indian holidays for 2027 (NSE has not published them), free-text social features. The explanations are fixed rules, not an AI. Hindi covers the interface only; lessons and legal pages are English. The Yahoo price feed is unofficial and untested here, and may not be licensed for redistribution. Prices fall back to labelled demo data when a feed fails.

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
3. **Scheduler** (fills limit and stop orders and fires alerts while nobody is logged in): in the GitHub repository, Settings, Secrets and variables, Actions, add `SITE_URL` (your site address, no trailing slash) and `CRON_SECRET` (the same value as in Vercel). The workflow in `.github/workflows/scheduler.yml` runs every 5 minutes. It is free for public repositories, best-effort, and GitHub turns scheduled jobs off after 60 days without repository activity. If you make the repository private, change the schedule to `*/30`.
4. Set `NEXT_PUBLIC_CONTACT_EMAIL`, then have a lawyer review `/terms`, `/privacy` and `/risk-disclosure` before you share the site widely. They are plain-language drafts, not legal advice.

Never paste secret keys into chat, issues or code. Put them only in Vercel and GitHub secrets.

## Checks

```bash
npm run typecheck && npm run lint && npm test && npm run build
```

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
