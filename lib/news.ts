import Parser from "rss-parser";

export interface NewsHeadline {
  title: string;
  url: string;
  source: string;
  publishedAt: string;
  /** Alleen gebruikt om coin-namen in te herkennen die niet in de titel zelf staan; niet per se getoond. */
  description: string;
}

const FEEDS: { source: string; url: string }[] = [
  { source: "CoinDesk", url: "https://www.coindesk.com/arc/outboundfeeds/rss/" },
  { source: "Cointelegraph", url: "https://cointelegraph.com/rss" },
];

const CACHE_TTL_MS = 20 * 60 * 1000; // nieuws hoeft niet verser dan ~20 min te zijn
let headlineCache: { data: NewsHeadline[]; ts: number } | null = null;

const parser = new Parser();

/**
 * Haalt en cachet headlines van beide RSS-feeds. Eén feed die faalt blokkeert de andere niet —
 * zelfde tolerante per-bron-aanpak als lib/coinUniverse.ts.
 */
export async function fetchAllHeadlines(): Promise<NewsHeadline[]> {
  if (headlineCache && Date.now() - headlineCache.ts < CACHE_TTL_MS) {
    return headlineCache.data;
  }

  const results = await Promise.allSettled(
    FEEDS.map(async (feed) => {
      const parsed = await parser.parseURL(feed.url);
      return (parsed.items ?? []).map((item): NewsHeadline => ({
        title: item.title ?? "",
        url: item.link ?? "",
        source: feed.source,
        publishedAt: item.isoDate ?? item.pubDate ?? new Date().toISOString(),
        description: item.contentSnippet ?? item.content ?? "",
      }));
    })
  );

  const headlines = results.flatMap((r) => (r.status === "fulfilled" ? r.value : []));
  headlineCache = { data: headlines, ts: Date.now() };
  return headlines;
}

const MIN_SYMBOL_LENGTH = 3;

function wholeWordMatch(text: string, word: string): boolean {
  if (!word) return false;
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`).test(text);
}

/**
 * Pure matcher: koppelt headlines aan een coin op naam (case-insensitive) of op ticker
 * (alleen als los hoofdletter-woord, en alleen bij tickers van 3+ tekens — korte tickers
 * geven te veel valse treffers met gewone Engelse woorden).
 */
export function matchHeadlinesToCoin(
  headlines: NewsHeadline[],
  name: string,
  symbol: string,
  maxItems = 3
): NewsHeadline[] {
  const nameLower = name.toLowerCase();
  const symbolUpper = symbol.toUpperCase();
  const symbolEligible = symbolUpper.length >= MIN_SYMBOL_LENGTH;

  const matches = headlines.filter((h) => {
    const combinedLower = `${h.title} ${h.description}`.toLowerCase();
    if (wholeWordMatch(combinedLower, nameLower)) return true;
    if (symbolEligible && wholeWordMatch(h.title, symbolUpper)) return true;
    return false;
  });

  return matches
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
    .slice(0, maxItems);
}

export async function getNewsForCoin(name: string, symbol: string, maxItems = 3): Promise<NewsHeadline[]> {
  const headlines = await fetchAllHeadlines();
  return matchHeadlinesToCoin(headlines, name, symbol, maxItems);
}
