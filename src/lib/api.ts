import { NextResponse } from "next/server";

export function json(data: unknown, init?: { status?: number; cache?: string }) {
  return NextResponse.json(data, {
    status: init?.status ?? 200,
    headers: init?.cache ? { "Cache-Control": init.cache } : { "Cache-Control": "no-store" },
  });
}

export function fail(status: number, message: string) {
  return json({ error: message }, { status });
}

/** Public market data is shared and delayed, so edges may cache it briefly. */
export const SHORT_CACHE = "public, s-maxage=20, stale-while-revalidate=60";
