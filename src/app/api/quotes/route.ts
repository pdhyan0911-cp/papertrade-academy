import { z } from "zod";
import { fail, json, SHORT_CACHE } from "@/lib/api";
import { getInstrument } from "@/lib/market/instruments";
import { getQuotes } from "@/lib/market/service";

const query = z.object({ symbols: z.string().min(1).max(2000) });

export async function GET(request: Request) {
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Pass symbols as a comma-separated list.");
  const symbols = [...new Set(parsed.data.symbols.split(",").map((s) => s.trim()).filter(Boolean))];
  if (symbols.length === 0 || symbols.length > 60) return fail(400, "Ask for 1 to 60 symbols at a time.");
  const known = symbols.filter((s) => getInstrument(s));
  try {
    const quotes = await getQuotes(known);
    return json({ quotes, unknown: symbols.filter((s) => !getInstrument(s)) }, { cache: SHORT_CACHE });
  } catch {
    return fail(503, "Market data is temporarily unavailable. Try again in a moment.");
  }
}
