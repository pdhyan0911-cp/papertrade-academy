/**
 * Official announcements: the latest press releases from the Federal Reserve, the Reserve Bank of India
 * and SEBI, read from their public RSS feeds. Only the headline, date and a link back to the publisher
 * are shown. This is not market news: it is what the institutions themselves publish.
 *
 * Titles are plain text. They are decoded from the feed but never treated as HTML, so always render them as text.
 *
 * The feeds are fetched on the server, cached for 15 minutes, and each one can fail on its own.
 * If a feed cannot be read the page says so and links to the publisher instead.
 */

export type FeedId = "fed" | "rbi" | "sebi";

interface FeedDef {
  id: FeedId;
  name: string;
  feedUrl: string;
  siteUrl: string;
  /** Links are accepted only when they point at one of these hosts. */
  hosts: readonly string[];
  /** Time zone to assume when the feed gives a time with no offset. */
  assumeOffset: string;
}

export const FEEDS: readonly FeedDef[] = [
  { id: "fed", name: "Federal Reserve", feedUrl: "https://www.federalreserve.gov/feeds/press_all.xml", siteUrl: "https://www.federalreserve.gov/newsevents/pressreleases.htm", hosts: ["www.federalreserve.gov", "federalreserve.gov"], assumeOffset: "+0000" },
  { id: "rbi", name: "Reserve Bank of India", feedUrl: "https://www.rbi.org.in/pressreleases_rss.xml", siteUrl: "https://www.rbi.org.in/Scripts/BS_PressReleaseDisplay.aspx", hosts: ["www.rbi.org.in", "rbi.org.in"], assumeOffset: "+0530" },
  { id: "sebi", name: "SEBI", feedUrl: "https://www.sebi.gov.in/sebirss.xml", siteUrl: "https://www.sebi.gov.in/sebiweb/home/HomeAction.do?doListing=yes&sid=1&ssid=1&smid=0", hosts: ["www.sebi.gov.in", "sebi.gov.in"], assumeOffset: "+0530" },
];

export interface Announcement {
  source: FeedId;
  title: string;
  url: string;
  /** ISO 8601 timestamp. SEBI gives a date only, so its time is midnight India time. */
  publishedAt: string;
}

export type SourceStatus = "ok" | "stale" | "unavailable";

export interface AnnouncementsResult {
  items: Announcement[];
  sources: Array<{ id: FeedId; name: string; siteUrl: string; status: SourceStatus }>;
  fetchedAt: string;
}

const MONTHS: Record<string, string> = { jan: "01", feb: "02", mar: "03", apr: "04", may: "05", jun: "06", jul: "07", aug: "08", sep: "09", oct: "10", nov: "11", dec: "12" };

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = e[1].toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) && code > 0 && code < 0x110000 ? String.fromCodePoint(code) : "";
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

/** Text of the first <tag> in an XML fragment, with CDATA unwrapped, markup stripped and entities decoded. */
function tagText(xml: string, tag: string): string {
  const m = new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, "i").exec(xml);
  if (!m) return "";
  let raw = m[1].trim();
  const cdata = /^<!\[CDATA\[([\s\S]*?)\]\]>$/.exec(raw);
  const wasCdata = Boolean(cdata);
  if (cdata) raw = cdata[1];
  // Markup is removed once on raw text. Entities are decoded after, so "&lt;b&gt;" stays as visible text.
  const stripped = wasCdata || /<[a-z!/]/i.test(raw) ? raw.replace(/<[^>]*>/g, " ") : raw;
  return decodeEntities(stripped).replace(/\s+/g, " ").trim();
}

/** Parses the three date styles the feeds use. Returns null when the text is not a date. */
export function parseFeedDate(text: string, assumeOffset: string): string | null {
  const t = text.trim();
  if (!t) return null;
  // SEBI: "26 Oct, 2026 +0530"
  const sebi = /^(\d{1,2}) ([A-Za-z]{3}),? (\d{4})(?: ([+-]\d{4}))?$/.exec(t);
  if (sebi) {
    const month = MONTHS[sebi[2].toLowerCase()];
    if (!month) return null;
    const off = sebi[4] ?? assumeOffset;
    const iso = `${sebi[3]}-${month}-${sebi[1].padStart(2, "0")}T00:00:00${off.slice(0, 3)}:${off.slice(3)}`;
    const ms = Date.parse(iso);
    return Number.isNaN(ms) ? null : new Date(ms).toISOString();
  }
  // RFC 822. RBI omits the zone, so add the assumed one. The shape is checked first because Date.parse
  // accepts all sorts of nonsense and would turn a stray word into the year 2000.
  if (!/^(?:[A-Za-z]{3}, )?\d{1,2} [A-Za-z]{3} \d{4} \d{2}:\d{2}(?::\d{2})?(?: (?:GMT|UTC|Z|[+-]\d{4}))?$/.test(t)) return null;
  const hasZone = /(GMT|UTC|Z|[+-]\d{4})$/i.test(t);
  const ms = Date.parse(hasZone ? t : `${t} ${assumeOffset}`);
  return Number.isNaN(ms) ? null : new Date(ms).toISOString();
}

/** Accepts a link only when it is https (or upgradable from http) and points at the publisher's own host. */
function safeLink(raw: string, hosts: readonly string[]): string | null {
  try {
    const u = new URL(raw.trim());
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    if (!hosts.includes(u.hostname.toLowerCase())) return null;
    u.protocol = "https:";
    return u.toString();
  } catch {
    return null;
  }
}

/** Reads the items of one RSS feed. Items with no usable title, link or date are dropped. */
export function parseFeed(xml: string, feed: Pick<FeedDef, "id" | "hosts" | "assumeOffset">, limit = 10): Announcement[] {
  const out: Announcement[] = [];
  const blocks = xml.match(/<item\b[\s\S]*?<\/item>/gi) ?? [];
  for (const block of blocks) {
    const title = tagText(block, "title").slice(0, 240);
    const url = safeLink(tagText(block, "link"), feed.hosts);
    const publishedAt = parseFeedDate(tagText(block, "pubDate"), feed.assumeOffset);
    if (!title || !url || !publishedAt) continue;
    out.push({ source: feed.id, title, url, publishedAt });
  }
  return out.sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, limit);
}

type FetchLike = (url: string, init: { signal: AbortSignal; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; text(): Promise<string> }>;

interface CacheEntry {
  at: number;
  items: Announcement[];
  status: SourceStatus;
}

export const TTL_MS = 15 * 60 * 1000;
const MAX_BYTES = 1_500_000;

/** A fetcher with its own cache. The site uses one shared instance; tests build their own. */
export function createAnnouncements(fetchImpl: FetchLike = fetch as unknown as FetchLike, nowMs: () => number = Date.now) {
  const cache = new Map<FeedId, CacheEntry>();
  const inflight = new Map<FeedId, Promise<CacheEntry>>();

  async function load(feed: FeedDef): Promise<CacheEntry> {
    const prev = cache.get(feed.id);
    if (prev && nowMs() - prev.at < TTL_MS) return prev;
    const running = inflight.get(feed.id);
    if (running) return running;
    const job = (async (): Promise<CacheEntry> => {
      try {
        const res = await fetchImpl(feed.feedUrl, {
          signal: AbortSignal.timeout(6000),
          headers: { "User-Agent": "PaperTradeAcademy/1.0 (education site; reads public press-release feeds)", Accept: "application/rss+xml, application/xml, text/xml" },
        });
        if (!res.ok) throw new Error(`status ${res.status}`);
        const body = (await res.text()).slice(0, MAX_BYTES);
        const items = parseFeed(body, feed);
        if (items.length === 0) throw new Error("no readable items");
        const entry: CacheEntry = { at: nowMs(), items, status: "ok" };
        cache.set(feed.id, entry);
        return entry;
      } catch {
        // Keep showing the last good copy, marked stale, and retry after a short pause rather than every request.
        const entry: CacheEntry = prev ? { ...prev, at: nowMs() - TTL_MS + 60_000, status: "stale" } : { at: nowMs() - TTL_MS + 60_000, items: [], status: "unavailable" };
        cache.set(feed.id, entry);
        return entry;
      } finally {
        inflight.delete(feed.id);
      }
    })();
    inflight.set(feed.id, job);
    return job;
  }

  return {
    async get(): Promise<AnnouncementsResult> {
      const entries = await Promise.all(FEEDS.map(async (f) => [f, await load(f)] as const));
      const items = entries.flatMap(([, e]) => e.items).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)).slice(0, 24);
      return {
        items,
        sources: entries.map(([f, e]) => ({ id: f.id, name: f.name, siteUrl: f.siteUrl, status: e.status })),
        fetchedAt: new Date(nowMs()).toISOString(),
      };
    },
  };
}

const g = globalThis as unknown as { __ptAnnouncements?: ReturnType<typeof createAnnouncements> };
export const announcements = () => (g.__ptAnnouncements ??= createAnnouncements());
