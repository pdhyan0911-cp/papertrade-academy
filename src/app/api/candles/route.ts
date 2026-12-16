import { z } from "zod";
import { fail, json, SHORT_CACHE } from "@/lib/api";
import { getInstrument } from "@/lib/market/instruments";
import { getCandles } from "@/lib/market/service";
import { INTERVAL_SECONDS, type Interval } from "@/lib/market/types";

const query = z.object({
  symbol: z.string().min(1).max(40),
  interval: z.enum(Object.keys(INTERVAL_SECONDS) as [Interval, ...Interval[]]).default("1d"),
  limit: z.coerce.number().int().min(10).max(700).default(300),
});

export async function GET(request: Request) {
  const parsed = query.safeParse(Object.fromEntries(new URL(request.url).searchParams));
  if (!parsed.success) return fail(400, "Invalid request. Check symbol, interval and limit.");
  const { symbol, interval, limit } = parsed.data;
  const inst = getInstrument(symbol);
  if (!inst) return fail(404, "Unknown instrument.");
  try {
    const res = await getCandles(symbol, interval, limit);
    return json(
      { symbol, interval, source: res.source, delayMin: res.delayMin, asOf: res.asOf, candles: res.candles },
      { cache: SHORT_CACHE },
    );
  } catch {
    return fail(503, "Market data is temporarily unavailable. Try again in a moment.");
  }
}
