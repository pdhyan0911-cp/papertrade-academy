import { z } from "zod";
import { fail, json } from "@/lib/api";
import { searchInstruments } from "@/lib/market/instruments";

const query = z.object({
  q: z.string().max(60).default(""),
  limit: z.coerce.number().int().min(1).max(40).default(15),
  tradable: z.enum(["0", "1"]).default("0"),
});

export async function GET(request: Request) {
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Invalid search.");
  const { q, limit, tradable } = parsed.data;
  const results = searchInstruments(q, limit, tradable === "1").map((i) => ({
    symbol: i.symbol,
    slug: i.slug,
    ticker: i.ticker,
    name: i.name,
    class: i.class,
    exchange: i.exchange,
    currency: i.quoteCurrency,
    decimals: i.decimals,
    tradable: i.tradable,
  }));
  return json({ results }, { cache: "public, s-maxage=300, stale-while-revalidate=600" });
}
