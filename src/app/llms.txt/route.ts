import { LEVELS, LESSONS } from "@/lib/learn/curriculum";
import { PATTERNS } from "@/lib/learn/patterns";
import { MARKETS } from "@/lib/market/markets";
import { SITE_NAME, SITE_URL } from "@/lib/site";

export const dynamic = "force-static";

/**
 * A plain-text map of the site for AI assistants and crawlers. It is a proposed convention, not a standard that
 * search engines promise to follow, so it is cheap to keep and not relied on. Facts only, built from the same
 * data as the pages so it cannot drift.
 */
export function GET() {
  const lines: string[] = [
    `# ${SITE_NAME}`,
    "",
    "> A free paper trading simulator and beginner trading course. Users practise with virtual money (USD 100,000 or INR 10,00,000) on delayed real market prices. No real money is ever used, and nothing here is investment advice.",
    "",
    "Facts:",
    "- Free to use. No deposits, withdrawals or real trades.",
    "- Markets: Indian stocks (NSE), US stocks, crypto, forex, commodities, and simulated options and futures at model prices.",
    "- Prices are delayed: 2 minutes for crypto, 15 minutes for everything else. If a data source is down, the app shows a labelled demo-data mode.",
    "- Interface languages: English and Hindi. Lessons are in English.",
    "",
    "## Course",
    `- [Course overview](${SITE_URL}/learn): ${LESSONS.length} lessons in ${LEVELS.length} levels, from zero to advanced`,
    ...LESSONS.map((l) => `- [${l.title}](${SITE_URL}/learn/${l.slug}): ${l.summary}`),
    `- [Candlestick pattern library](${SITE_URL}/learn/candlesticks): ${PATTERNS.length} patterns with confirmation rules and failure modes`,
    "",
    "## Markets and prices",
    `- [Markets overview](${SITE_URL}/markets)`,
    ...MARKETS.map((m) => `- [${m.title}](${SITE_URL}/markets/${m.slug})`),
    `- [Economic calendar and market holidays](${SITE_URL}/calendar)`,
    "",
    "## About and policies",
    `- [About](${SITE_URL}/about): what it is, what it is not and its known limits`,
    `- [Risk disclosure](${SITE_URL}/risk-disclosure)`,
    `- [Terms of use](${SITE_URL}/terms)`,
    `- [Privacy policy](${SITE_URL}/privacy)`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "content-type": "text/plain; charset=utf-8" } });
}
