import { describe, expect, it, vi } from "vitest";
import { FEEDS, TTL_MS, createAnnouncements, parseFeed, parseFeedDate } from "./announcements";

const FED_XML = `<?xml version="1.0"?><rss version="2.0"><channel><title>FRB: Press Release - All Releases</title>
<item><title><![CDATA[Federal Reserve issues FOMC statement]]></title><link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/monetary20261209a.htm]]></link><guid><![CDATA[x]]></guid><description><![CDATA[Federal Reserve issues FOMC statement]]></description><category>Monetary Policy</category><pubDate><![CDATA[Wed, 09 Dec 2026 19:00:00 GMT]]></pubDate></item>
<item><title><![CDATA[Board announces &amp; approves a rule]]></title><link><![CDATA[https://www.federalreserve.gov/newsevents/pressreleases/other20261211a.htm]]></link><pubDate><![CDATA[Fri, 11 Dec 2026 16:00:00 GMT]]></pubDate></item>
</channel></rss>`;

const RBI_XML = `<rss version="2.0"><channel><title>PRESS RELEASES FROM RBI</title><link>http://www.rbi.org.in</link>
<item><title><![CDATA[RBI imposes monetary penalty on a bank]]></title><description><![CDATA[<table><tr><td>text</td></tr></table>]]></description><link>https://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64201</link><pubDate>Tue, 15 Dec 2026 19:20:00</pubDate></item>
<item><title><![CDATA[Weekly statistical supplement]]></title><link>http://www.rbi.org.in/scripts/BS_PressReleaseDisplay.aspx?prid=64200</link><pubDate>Tue, 15 Dec 2026 19:00:00</pubDate></item>
</channel></rss>`;

const SEBI_XML = `<rss version="2.0"><channel><title>SEBI RSS Feed</title><pubDate>27 Oct 2026 14:00:02 +0530</pubDate>
<item><title>Master Circular for Stock Exchanges</title><description>Master Circular for Stock Exchanges</description><link>https://www.sebi.gov.in/legal/circulars/oct-2026/master_1.html</link><pubDate>26 Oct, 2026 +0530</pubDate></item>
</channel></rss>`;

const feedById = (id: string) => FEEDS.find((f) => f.id === id)!;
const ok = (xml: string) => ({ ok: true, status: 200, text: async () => xml });

describe("parseFeedDate", () => {
  it("reads RFC 822 with a zone", () => {
    expect(parseFeedDate("Fri, 11 Dec 2026 16:00:00 GMT", "+0000")).toBe("2026-12-11T16:00:00.000Z");
  });
  it("assumes India time when the feed gives no zone (RBI)", () => {
    expect(parseFeedDate("Tue, 15 Dec 2026 19:20:00", "+0530")).toBe("2026-12-15T13:50:00.000Z");
  });
  it("reads SEBI's date-only style with and without an offset", () => {
    expect(parseFeedDate("26 Oct, 2026 +0530", "+0530")).toBe("2026-10-25T18:30:00.000Z");
    expect(parseFeedDate("5 Nov, 2026", "+0530")).toBe("2026-11-04T18:30:00.000Z");
  });
  it("rejects nonsense", () => {
    expect(parseFeedDate("", "+0000")).toBeNull();
    expect(parseFeedDate("yesterday", "+0000")).toBeNull();
    expect(parseFeedDate("31 Foo, 2026", "+0000")).toBeNull();
  });
});

describe("parseFeed", () => {
  it("parses the Federal Reserve feed: CDATA, entities, newest first", () => {
    const items = parseFeed(FED_XML, feedById("fed"));
    expect(items.map((i) => i.title)).toEqual(["Board announces & approves a rule", "Federal Reserve issues FOMC statement"]);
    expect(items[0].url).toBe("https://www.federalreserve.gov/newsevents/pressreleases/other20261211a.htm");
    expect(items[0].publishedAt).toBe("2026-12-11T16:00:00.000Z");
  });
  it("parses RBI: upgrades http links to https and ignores HTML in descriptions", () => {
    const items = parseFeed(RBI_XML, feedById("rbi"));
    expect(items.length).toBe(2);
    expect(items[1].url.startsWith("https://www.rbi.org.in/")).toBe(true);
    expect(items.every((i) => i.source === "rbi")).toBe(true);
  });
  it("parses SEBI's non-standard date", () => {
    const [item] = parseFeed(SEBI_XML, feedById("sebi"));
    expect(item.publishedAt).toBe("2026-10-25T18:30:00.000Z");
  });
  it("drops items with links to other hosts or non-web schemes", () => {
    const bad = `<rss><channel>
<item><title>Evil</title><link>https://evil.example.com/x</link><pubDate>Fri, 11 Dec 2026 16:00:00 GMT</pubDate></item>
<item><title>Script</title><link>javascript:alert(1)</link><pubDate>Fri, 11 Dec 2026 16:00:00 GMT</pubDate></item>
<item><title>Lookalike</title><link>https://www.federalreserve.gov.evil.example/x</link><pubDate>Fri, 11 Dec 2026 16:00:00 GMT</pubDate></item>
<item><title>Good</title><link>https://www.federalreserve.gov/a.htm</link><pubDate>Fri, 11 Dec 2026 16:00:00 GMT</pubDate></item>
</channel></rss>`;
    expect(parseFeed(bad, feedById("fed")).map((i) => i.title)).toEqual(["Good"]);
  });
  it("drops items missing a title, link or date, and tolerates garbage", () => {
    expect(parseFeed("<rss><channel><item><title>No link</title></item></channel></rss>", feedById("fed"))).toEqual([]);
    expect(parseFeed("not xml at all", feedById("fed"))).toEqual([]);
    expect(parseFeed("", feedById("fed"))).toEqual([]);
  });
  it("strips real tags from CDATA and leaves escaped text as plain text (the page renders it as text, never HTML)", () => {
    const xml = `<rss><channel><item><title><![CDATA[<b>Bold</b> &lt;script&gt;alert(1)&lt;/script&gt;]]></title><link>https://www.federalreserve.gov/a.htm</link><pubDate>Fri, 11 Dec 2026 16:00:00 GMT</pubDate></item></channel></rss>`;
    const [item] = parseFeed(xml, feedById("fed"));
    expect(item.title).not.toContain("<b>");
    expect(item.title).toBe("Bold <script>alert(1)</script>");
  });
  it("limits how many items are kept", () => {
    const many = Array.from({ length: 30 }, (_, i) => `<item><title>T${i}</title><link>https://www.federalreserve.gov/${i}.htm</link><pubDate>Fri, ${String(1 + (i % 28)).padStart(2, "0")} Dec 2026 16:00:00 GMT</pubDate></item>`).join("");
    expect(parseFeed(`<rss>${many}</rss>`, feedById("fed"), 5).length).toBe(5);
  });
});

describe("announcements service", () => {
  const route = (map: Record<string, ReturnType<typeof ok> | Error>) => vi.fn(async (url: string) => {
    const r = map[url];
    if (r instanceof Error) throw r;
    return r ?? { ok: false, status: 404, text: async () => "" };
  });

  it("merges the three feeds newest first and reports each source as ok", async () => {
    const fetchFn = route({ [feedById("fed").feedUrl]: ok(FED_XML), [feedById("rbi").feedUrl]: ok(RBI_XML), [feedById("sebi").feedUrl]: ok(SEBI_XML) });
    const svc = createAnnouncements(fetchFn, () => 1_000_000);
    const res = await svc.get();
    expect(res.sources.map((s) => s.status)).toEqual(["ok", "ok", "ok"]);
    expect(res.items.length).toBe(5);
    expect(res.items[0].source).toBe("rbi");
    const dates = res.items.map((i) => i.publishedAt);
    expect([...dates].sort().reverse()).toEqual(dates);
  });
  it("one failing source does not hide the others", async () => {
    const fetchFn = route({ [feedById("fed").feedUrl]: ok(FED_XML), [feedById("rbi").feedUrl]: new Error("blocked"), [feedById("sebi").feedUrl]: { ok: false, status: 403, text: async () => "" } });
    const res = await createAnnouncements(fetchFn, () => 1).get();
    expect(res.sources.map((s) => [s.id, s.status])).toEqual([["fed", "ok"], ["rbi", "unavailable"], ["sebi", "unavailable"]]);
    expect(res.items.every((i) => i.source === "fed")).toBe(true);
  });
  it("everything down gives an empty list and three unavailable sources, not an error", async () => {
    const res = await createAnnouncements(route({}), () => 1).get();
    expect(res.items).toEqual([]);
    expect(res.sources.every((s) => s.status === "unavailable")).toBe(true);
  });
  it("caches for 15 minutes, then refetches", async () => {
    let now = 5_000_000;
    const fetchFn = route({ [feedById("fed").feedUrl]: ok(FED_XML), [feedById("rbi").feedUrl]: ok(RBI_XML), [feedById("sebi").feedUrl]: ok(SEBI_XML) });
    const svc = createAnnouncements(fetchFn, () => now);
    await svc.get();
    await svc.get();
    expect(fetchFn).toHaveBeenCalledTimes(3);
    now += TTL_MS - 1;
    await svc.get();
    expect(fetchFn).toHaveBeenCalledTimes(3);
    now += 2;
    await svc.get();
    expect(fetchFn).toHaveBeenCalledTimes(6);
  });
  it("serves the last good copy as stale when a refresh fails, and retries within a minute", async () => {
    let now = 9_000_000;
    let fail = false;
    const fetchFn = vi.fn(async (url: string) => {
      if (fail) throw new Error("down");
      return ok(url === feedById("fed").feedUrl ? FED_XML : url === feedById("rbi").feedUrl ? RBI_XML : SEBI_XML);
    });
    const svc = createAnnouncements(fetchFn, () => now);
    await svc.get();
    fail = true;
    now += TTL_MS + 1;
    const res = await svc.get();
    expect(res.sources.every((s) => s.status === "stale")).toBe(true);
    expect(res.items.length).toBe(5);
    const calls = fetchFn.mock.calls.length;
    now += 30_000;
    await svc.get();
    expect(fetchFn.mock.calls.length).toBe(calls); // not hammering a broken feed
    now += 40_000;
    await svc.get();
    expect(fetchFn.mock.calls.length).toBe(calls + 3);
  });
  it("merges simultaneous requests into one fetch per feed", async () => {
    const fetchFn = route({ [feedById("fed").feedUrl]: ok(FED_XML), [feedById("rbi").feedUrl]: ok(RBI_XML), [feedById("sebi").feedUrl]: ok(SEBI_XML) });
    const svc = createAnnouncements(fetchFn, () => 1);
    await Promise.all([svc.get(), svc.get(), svc.get()]);
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });
});
