import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getInstrument, INSTRUMENTS } from "../instruments";
import { getCandles, getQuote, providerHealth } from "../service";
import { FeedSkip } from "./types";
import { latestSession, parseValues, twelveConfigured, twelveProvider } from "./twelvedata";

const KEY = "abcdef0123456789abcdef0123456789";

type Budget = { stamps: number[]; day: string; today: number; pausedUntil: number; blocked: Map<string, number> };
function resetState() {
  const g = globalThis as unknown as { __ptTwelve?: Budget; __ptMarket?: { cache: Map<string, unknown>; breaker: Map<string, unknown>; health: Map<string, unknown> } };
  if (g.__ptTwelve) {
    Object.assign(g.__ptTwelve, { stamps: [], day: "", today: 0, pausedUntil: 0 });
    g.__ptTwelve.blocked.clear();
  }
  g.__ptMarket?.cache.clear();
  g.__ptMarket?.breaker.clear();
  g.__ptMarket?.health.clear();
}

/** Rows as Twelve Data sends them: newest first, every number a string. */
function rows(endSec: number, count: number, stepSec: number, price = 100) {
  const out: Array<Record<string, string>> = [];
  for (let i = 0; i < count; i++) {
    const t = endSec - i * stepSec;
    const d = new Date(t * 1000).toISOString();
    const datetime = stepSec >= 86400 ? d.slice(0, 10) : `${d.slice(0, 10)} ${d.slice(11, 19)}`;
    out.push({ datetime, open: String(price + i * 0.01), high: String(price + i * 0.01 + 0.2), low: String(price + i * 0.01 - 0.2), close: String(price + i * 0.01 + 0.05), volume: "1000" });
  }
  return out;
}

const calls: Array<{ url: string; headers: Record<string, string> }> = [];
/** Requests that went to Twelve Data (the Yahoo fallback is mocked too, and is not counted). */
const tdCalls = () => calls.filter((c) => c.url.includes("api.twelvedata.com"));
const sym = (ticker: string) => INSTRUMENTS.find((i) => i.ticker === ticker)!.symbol;
function mockFetch(handler: (url: string) => { status?: number; body: unknown }) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
      calls.push({ url, headers: init?.headers ?? {} });
      const r = handler(url);
      return { ok: (r.status ?? 200) < 400, status: r.status ?? 200, json: async () => r.body };
    }),
  );
}

beforeEach(() => {
  calls.length = 0;
  resetState();
  vi.stubEnv("TWELVEDATA_API_KEY", KEY);
  vi.stubEnv("MARKET_DATA_MODE", "auto");
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("symbol mapping", () => {
  it("maps US stocks, forex and metals, and leaves Indian stocks and indices out", () => {
    expect(getInstrument("NASDAQ:AAPL")?.provider.twelve).toBe("AAPL");
    expect(getInstrument("FX:EURUSD")?.provider.twelve).toBe("EUR/USD");
    expect(getInstrument("COMEX:GOLD")?.provider.twelve).toBe("XAU/USD");
    expect(getInstrument("COMEX:CRUDEOIL")?.provider.twelve).toBeUndefined();
    expect(getInstrument("NSE:RELIANCE")?.provider.twelve).toBeUndefined();
    expect(getInstrument("INDEX:SPX")?.provider.twelve).toBeUndefined();
  });

  it("writes share classes with a dot", () => {
    const brk = INSTRUMENTS.find((i) => i.ticker === "BRK-B")!;
    expect(brk.provider.yahoo).toBe("BRK-B");
    expect(brk.provider.twelve).toBe("BRK.B");
  });
});

describe("configuration", () => {
  it("is off without a plausible key", () => {
    vi.stubEnv("TWELVEDATA_API_KEY", "");
    expect(twelveConfigured()).toBe(false);
    vi.stubEnv("TWELVEDATA_API_KEY", "short");
    expect(twelveConfigured()).toBe(false);
    vi.stubEnv("TWELVEDATA_API_KEY", KEY);
    expect(twelveConfigured()).toBe(true);
  });

  it("only supports mapped instruments, and only with a key", () => {
    const aapl = getInstrument("NASDAQ:AAPL")!;
    const reliance = getInstrument("NSE:RELIANCE")!;
    expect(twelveProvider.supports(aapl)).toBe(true);
    expect(twelveProvider.supports(reliance)).toBe(false);
    vi.stubEnv("TWELVEDATA_API_KEY", "");
    expect(twelveProvider.supports(aapl)).toBe(false);
  });
});

describe("parsing", () => {
  it("returns candles oldest first with numbers", () => {
    const c = parseValues({ values: rows(1_800_000_000, 5, 300) });
    expect(c).toHaveLength(5);
    expect(c[0].time).toBeLessThan(c[4].time);
    expect(typeof c[0].open).toBe("number");
    expect(c[4].time).toBe(1_800_000_000);
  });

  it("reads date-only daily rows as midnight UTC", () => {
    const c = parseValues({ values: [{ datetime: "2026-12-24", open: "1", high: "2", low: "0.5", close: "1.5", volume: "9" }] });
    expect(c[0].time).toBe(Date.parse("2026-12-24T00:00:00Z") / 1000);
  });

  it("treats missing volume as zero and skips broken rows", () => {
    const c = parseValues({
      values: [
        { datetime: "2026-12-24 10:00:00", open: "1", high: "2", low: "0.5", close: "1.5" },
        { datetime: "nonsense", open: "1", high: "2", low: "0.5", close: "1.5" },
        { datetime: "2026-12-24 10:01:00", open: "x", high: "2", low: "0.5", close: "1.5" },
      ],
    });
    expect(c).toHaveLength(1);
    expect(c[0].volume).toBe(0);
  });

  it("throws on an empty answer", () => {
    expect(() => parseValues({ values: [] })).toThrow();
    expect(() => parseValues({})).toThrow();
  });
});

describe("latestSession", () => {
  const day = (iso: string) => Date.parse(iso) / 1000;
  const minutes = (startIso: string, n: number, price: number) =>
    Array.from({ length: n }, (_, i) => ({ time: day(startIso) + i * 60, open: price, high: price + 1, low: price - 1, close: price + i * 0.1, volume: 10 }));

  it("uses the last visible day and the close before it", () => {
    const monday = minutes("2026-12-21T14:30:00Z", 390, 100);
    const tuesday = minutes("2026-12-22T14:30:00Z", 390, 110);
    const all = [...monday, ...tuesday];
    const end = day("2026-12-22T20:00:00Z");
    const { session, prevClose } = latestSession(all, end);
    expect(session[0].time).toBe(day("2026-12-22T14:30:00Z"));
    expect(prevClose).toBe(monday[monday.length - 1].close);
  });

  it("keeps showing the old day while the new day is still hidden by the delay", () => {
    const monday = minutes("2026-12-21T14:30:00Z", 390, 100);
    const tuesday = minutes("2026-12-22T14:30:00Z", 30, 110);
    const end = day("2026-12-22T14:20:00Z");
    const { session } = latestSession([...monday, ...tuesday], end);
    expect(session[0].time).toBe(day("2026-12-21T14:30:00Z"));
  });

  it("falls back to the first open when there is no earlier day", () => {
    const only = minutes("2026-12-22T14:30:00Z", 10, 50);
    const { prevClose } = latestSession(only, day("2026-12-22T15:00:00Z"));
    expect(prevClose).toBe(50);
  });
});

describe("requests", () => {
  const nowSec = () => Math.floor(Date.now() / 1000);

  it("sends the key in a header, never in the address", async () => {
    mockFetch(() => ({ body: { status: "ok", values: rows(nowSec() - 1800, 100, 300) } }));
    const res = await getCandles("NASDAQ:AAPL", "5m", 50);
    expect(res.source).toBe("twelvedata");
    expect(tdCalls().length).toBeGreaterThan(0);
    for (const c of tdCalls()) {
      expect(c.url).not.toContain(KEY);
      expect(c.headers.authorization).toBe(`apikey ${KEY}`);
      expect(c.url).toContain("api.twelvedata.com");
    }
  });

  it("serves a quote from one-minute candles", async () => {
    mockFetch(() => ({ body: { status: "ok", values: rows(nowSec() - 1800, 1500, 60, 200) } }));
    const q = await getQuote("NASDAQ:MSFT");
    expect(q.source).toBe("twelvedata");
    expect(q.price).toBeGreaterThan(0);
  });

  it("does not ask for the same data twice within the cache window", async () => {
    mockFetch(() => ({ body: { status: "ok", values: rows(nowSec() - 1800, 100, 300) } }));
    await getCandles("NASDAQ:NVDA", "5m", 50);
    const n = tdCalls().length;
    await getCandles("NASDAQ:NVDA", "5m", 50);
    expect(tdCalls().length).toBe(n);
  });

  it("stops at seven requests a minute and falls back to labelled demo data", async () => {
    mockFetch(() => ({ body: { status: "ok", values: rows(nowSec() - 1800, 60, 300) } }));
    const symbols = ["NASDAQ:AAPL", "NASDAQ:MSFT", "NASDAQ:NVDA", "NASDAQ:AMZN", "NASDAQ:GOOGL", "NASDAQ:META", "NASDAQ:TSLA", "NASDAQ:NFLX"];
    const sources: string[] = [];
    for (const s of symbols) {
      const inst = getInstrument(s);
      if (!inst) continue;
      sources.push((await getCandles(s, "1h", 20).catch(() => ({ source: "error" }))).source);
    }
    // Each chart costs a candle request and a quote request, so the budget runs out part way.
    expect(sources.filter((s) => s === "twelvedata").length).toBeGreaterThan(0);
    expect(sources).toContain("demo");
    expect(tdCalls().length).toBeLessThanOrEqual(7);
  });

  it("pauses after a 429 without marking the feed unhealthy", async () => {
    mockFetch(() => ({ status: 429, body: { code: 429, status: "error", message: "Too many requests" } }));
    const res = await getCandles("NASDAQ:AMD", "5m", 50);
    expect(res.source).toBe("demo");
    const n = tdCalls().length;
    await getCandles("NASDAQ:INTC", "5m", 50);
    expect(tdCalls().length).toBe(n); // paused: no more requests
  });

  it("remembers a symbol the plan refuses", async () => {
    mockFetch(() => ({ body: { code: 403, status: "error", message: "This symbol is available starting with Grow plan" } }));
    const a = await getCandles("COMEX:GOLD", "1d", 30);
    expect(a.source).toBe("demo");
    const n = tdCalls().length;
    // A different interval is a different cache entry, but the symbol is known to be refused.
    await getCandles("COMEX:GOLD", "1h", 30);
    expect(tdCalls().length).toBe(n);
  });

  it("reports a rejected key on the health list and keeps the key out of it", async () => {
    mockFetch(() => ({ body: { code: 401, status: "error", message: `apikey ${KEY} is invalid` } }));
    await getCandles(sym("ORCL"), "5m", 50);
    const h = providerHealth();
    expect(h.twelvedata?.ok).toBe(false);
    expect(JSON.stringify(h)).not.toContain(KEY);
  });

  it("keeps recent real data when a refresh falls back to demo", async () => {
    let fail = false;
    mockFetch(() => (fail ? { status: 429, body: { code: 429, status: "error", message: "limit" } } : { body: { status: "ok", values: rows(Math.floor(Date.now() / 1000) - 1800, 100, 300) } }));
    const first = await getCandles("NASDAQ:ADBE", "5m", 50);
    expect(first.source).toBe("twelvedata");
    // Expire the cached entries, then make the feed fail.
    const g = globalThis as unknown as { __ptMarket: { cache: Map<string, { expires: number }> } };
    for (const e of g.__ptMarket.cache.values()) e.expires = Date.now() - 1000;
    fail = true;
    const second = await getCandles("NASDAQ:ADBE", "5m", 50);
    expect(second.source).toBe("twelvedata");
  });
});

describe("FeedSkip", () => {
  it("is an Error with its own name", () => {
    const e = new FeedSkip("x");
    expect(e).toBeInstanceOf(Error);
    expect(e.name).toBe("FeedSkip");
  });
});
