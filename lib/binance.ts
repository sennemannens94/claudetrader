// Binance public REST helpers. Alleen read-only marktdata — geen signed/trading endpoints.
// Basis-URL kan indien gewenst omgezet worden naar de data-only host.
const BINANCE_BASE = "https://api.binance.com/api/v3";
const BINANCE_DATA_BASE = "https://data-api.binance.vision/api/v3";

export interface BinanceExchangeSymbol {
  symbol: string;
  baseAsset: string;
  quoteAsset: string;
  status: string;
  isSpotTradingAllowed: boolean;
}

export interface BinanceTicker24h {
  symbol: string;
  priceChangePercent: string;
  lastPrice: string;
  quoteVolume: string;
  volume: string;
  highPrice: string;
  lowPrice: string;
}

export interface Kline {
  openTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  closeTime: number;
}

async function fetchWithRetry(url: string, retries = 3): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { next: { revalidate: 0 } });
      if (res.status === 429 || res.status === 418) {
        const waitMs = 500 * Math.pow(2, attempt);
        await new Promise((r) => setTimeout(r, waitMs));
        continue;
      }
      if (!res.ok) {
        throw new Error(`Binance request faalde: ${res.status} ${res.statusText} (${url})`);
      }
      return res;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 300 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("Binance request faalde na retries");
}

let exchangeInfoCache: { data: BinanceExchangeSymbol[]; ts: number } | null = null;
const EXCHANGE_INFO_TTL_MS = 1000 * 60 * 30;

export async function getExchangeInfo(base = BINANCE_BASE): Promise<BinanceExchangeSymbol[]> {
  if (exchangeInfoCache && Date.now() - exchangeInfoCache.ts < EXCHANGE_INFO_TTL_MS) {
    return exchangeInfoCache.data;
  }
  const res = await fetchWithRetry(`${base}/exchangeInfo`);
  const json = (await res.json()) as { symbols: BinanceExchangeSymbol[] };
  const symbols = json.symbols.filter((s) => s.quoteAsset === "USDT");
  exchangeInfoCache = { data: symbols, ts: Date.now() };
  return symbols;
}

let tickerCache: { data: BinanceTicker24h[]; ts: number } | null = null;
const TICKER_TTL_MS = 1000 * 60;

export async function getAllTickers24h(base = BINANCE_BASE): Promise<BinanceTicker24h[]> {
  if (tickerCache && Date.now() - tickerCache.ts < TICKER_TTL_MS) {
    return tickerCache.data;
  }
  const res = await fetchWithRetry(`${base}/ticker/24hr`);
  const json = (await res.json()) as BinanceTicker24h[];
  tickerCache = { data: json, ts: Date.now() };
  return json;
}

function parseKlines(raw: unknown[][]): Kline[] {
  return raw.map((k) => ({
    openTime: k[0] as number,
    open: parseFloat(k[1] as string),
    high: parseFloat(k[2] as string),
    low: parseFloat(k[3] as string),
    close: parseFloat(k[4] as string),
    volume: parseFloat(k[5] as string),
    closeTime: k[6] as number,
  }));
}

export async function getKlines(
  symbol: string,
  interval: "15m" | "1h" | "4h" | "1d",
  limit = 100,
  base = BINANCE_BASE
): Promise<Kline[]> {
  const res = await fetchWithRetry(
    `${base}/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&limit=${limit}`
  );
  const raw = (await res.json()) as unknown[][];
  return parseKlines(raw);
}

/**
 * Haalt historische klines op over een tijdsbereik, met paginering (Binance staat max 1000
 * candles per call toe). Alleen gebruikt voor backtesting — de live scanners gebruiken de
 * simpelere `getKlines` met een vaste `limit`.
 */
export async function getKlinesRange(
  symbol: string,
  interval: "15m" | "1h" | "4h" | "1d",
  startTime: number,
  endTime: number,
  base = BINANCE_BASE
): Promise<Kline[]> {
  const all: Kline[] = [];
  let cursor = startTime;
  while (cursor < endTime) {
    const res = await fetchWithRetry(
      `${base}/klines?symbol=${encodeURIComponent(symbol)}&interval=${interval}&startTime=${cursor}&endTime=${endTime}&limit=1000`
    );
    const raw = (await res.json()) as unknown[][];
    if (raw.length === 0) break;
    const batch = parseKlines(raw);
    all.push(...batch);
    const lastCloseTime = batch[batch.length - 1].closeTime;
    if (batch.length < 1000 || lastCloseTime >= endTime) break;
    cursor = lastCloseTime + 1;
  }
  return all;
}

export async function getSpotPrice(symbol: string, base = BINANCE_BASE): Promise<number | null> {
  try {
    const res = await fetchWithRetry(`${base}/ticker/price?symbol=${encodeURIComponent(symbol)}`);
    const json = (await res.json()) as { price: string };
    return parseFloat(json.price);
  } catch {
    return null;
  }
}

// -------- Symbol / link helpers --------

export function toUsdtPair(baseAsset: string): string {
  return `${baseAsset.toUpperCase()}USDT`;
}

export function binanceSpotUrl(baseAsset: string): string {
  return `https://www.binance.com/nl/trade/${baseAsset.toUpperCase()}_USDT?type=spot`;
}

export function binanceFuturesUrl(baseAsset: string): string {
  return `https://www.binance.com/nl/futures/${baseAsset.toUpperCase()}USDT`;
}

let futuresSymbolsCache: { data: Set<string>; ts: number } | null = null;
const FUTURES_TTL_MS = 1000 * 60 * 30;

export async function getFuturesSymbols(): Promise<Set<string>> {
  if (futuresSymbolsCache && Date.now() - futuresSymbolsCache.ts < FUTURES_TTL_MS) {
    return futuresSymbolsCache.data;
  }
  try {
    const res = await fetchWithRetry("https://fapi.binance.com/fapi/v1/exchangeInfo");
    const json = (await res.json()) as { symbols: { symbol: string; contractType?: string; status: string }[] };
    const set = new Set(
      json.symbols
        .filter((s) => s.status === "TRADING" && s.symbol.endsWith("USDT"))
        .map((s) => s.symbol)
    );
    futuresSymbolsCache = { data: set, ts: Date.now() };
    return set;
  } catch {
    return new Set();
  }
}
