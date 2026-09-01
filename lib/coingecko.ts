// CoinGecko public API helpers (geen API key nodig, gebruikt de gratis /api/v3 endpoints).
const CG_BASE = "https://api.coingecko.com/api/v3";

export interface CoinGeckoMarketCoin {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  price_change_percentage_24h_in_currency?: number;
  price_change_percentage_7d_in_currency?: number;
  price_change_percentage_30d_in_currency?: number;
  category?: string;
}

interface RawCgCoin {
  id: string;
  symbol: string;
  name: string;
  current_price: number;
  market_cap: number;
  total_volume: number;
  price_change_percentage_24h_in_currency: number | null;
  price_change_percentage_7d_in_currency: number | null;
  price_change_percentage_30d_in_currency: number | null;
}

let marketsCache: { data: CoinGeckoMarketCoin[]; ts: number } | null = null;
const MARKETS_TTL_MS = 1000 * 60 * 5;

async function fetchWithRetry(url: string, retries = 2): Promise<Response> {
  let lastErr: unknown;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const res = await fetch(url, { next: { revalidate: 0 } });
      if (res.status === 429) {
        await new Promise((r) => setTimeout(r, 800 * (attempt + 1)));
        continue;
      }
      if (!res.ok) throw new Error(`CoinGecko request faalde: ${res.status}`);
      return res;
    } catch (err) {
      lastErr = err;
      await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw lastErr instanceof Error ? lastErr : new Error("CoinGecko request faalde na retries");
}

/** Haalt de top-N coins op met 24h/7d/30d wijziging. Gooit een error bij falen (caller vangt af met demo-data). */
export async function getTopMarkets(perPage = 250, pages = 1): Promise<CoinGeckoMarketCoin[]> {
  if (marketsCache && Date.now() - marketsCache.ts < MARKETS_TTL_MS) {
    return marketsCache.data;
  }
  const all: CoinGeckoMarketCoin[] = [];
  for (let page = 1; page <= pages; page++) {
    const url = `${CG_BASE}/coins/markets?vs_currency=usd&order=market_cap_desc&per_page=${perPage}&page=${page}&sparkline=false&price_change_percentage=24h,7d,30d`;
    const res = await fetchWithRetry(url);
    const json = (await res.json()) as RawCgCoin[];
    all.push(
      ...json.map((c) => ({
        id: c.id,
        symbol: c.symbol.toUpperCase(),
        name: c.name,
        current_price: c.current_price,
        market_cap: c.market_cap,
        total_volume: c.total_volume,
        price_change_percentage_24h_in_currency: c.price_change_percentage_24h_in_currency ?? undefined,
        price_change_percentage_7d_in_currency: c.price_change_percentage_7d_in_currency ?? undefined,
        price_change_percentage_30d_in_currency: c.price_change_percentage_30d_in_currency ?? undefined,
      }))
    );
  }
  marketsCache = { data: all, ts: Date.now() };
  return all;
}

export interface GlobalMarketData {
  totalMarketCapUsd: number;
  btcDominance: number;
  marketCapChange24h: number;
}

let globalCache: { data: GlobalMarketData; ts: number } | null = null;
const GLOBAL_TTL_MS = 1000 * 60 * 5;

export async function getGlobalMarket(): Promise<GlobalMarketData> {
  if (globalCache && Date.now() - globalCache.ts < GLOBAL_TTL_MS) {
    return globalCache.data;
  }
  const res = await fetchWithRetry(`${CG_BASE}/global`);
  const json = (await res.json()) as {
    data: {
      total_market_cap: Record<string, number>;
      market_cap_percentage: Record<string, number>;
      market_cap_change_percentage_24h_usd: number;
    };
  };
  const data: GlobalMarketData = {
    totalMarketCapUsd: json.data.total_market_cap.usd,
    btcDominance: json.data.market_cap_percentage.btc,
    marketCapChange24h: json.data.market_cap_change_percentage_24h_usd,
  };
  globalCache = { data, ts: Date.now() };
  return data;
}

// Grove categorie-mapping op basis van bekende symbolen/namen. CoinGecko's category-endpoint
// vereist per-coin calls (rate-limit gevoelig); we gebruiken daarom een lichte heuristiek
// die in explain.ts en scoring.ts als "narrative bonus" dient.
const CATEGORY_MAP: Record<string, string> = {
  BTC: "L1", ETH: "L1", SOL: "L1", ADA: "L1", AVAX: "L1", DOT: "L1", NEAR: "L1", ATOM: "L1",
  SUI: "L1", APT: "L1", SEI: "L1", TON: "L1", TRX: "L1", ETC: "L1",
  UNI: "DeFi", AAVE: "DeFi", MKR: "DeFi", CRV: "DeFi", LDO: "DeFi", COMP: "DeFi", SNX: "DeFi",
  PENDLE: "DeFi", JUP: "DeFi", RAY: "DeFi", GMX: "DeFi",
  LINK: "oracle", PYTH: "oracle", BAND: "oracle",
  FET: "AI", AGIX: "AI", RNDR: "AI", TAO: "AI", WLD: "AI", GRT: "AI",
  XMR: "privacy", ZEC: "privacy", SCRT: "privacy",
  ONDO: "RWA", POLYX: "RWA", CFG: "RWA",
  BNB: "exchange-token", OKB: "exchange-token", CRO: "exchange-token", LEO: "exchange-token",
  USDT: "stable", USDC: "stable", DAI: "stable", FDUSD: "stable", TUSD: "stable",
};

export function guessCategory(symbol: string): string {
  return CATEGORY_MAP[symbol.toUpperCase()] ?? "overig";
}

// Ontdekt tijdens het backtesten: USD1/RLUSD ontbraken en werden dus als "gewone" volatiele coin
// meegenomen — een stablecoin-pair genereert dan alleen ruis (het micro-bewegingetje wordt volledig
// opgegeten door fees/slippage, dus élk signaal erop is een gegarandeerd verlies, TP2 of niet).
const STABLE_SYMBOLS = new Set([
  "USDT", "USDC", "DAI", "FDUSD", "TUSD", "USDE", "PYUSD", "USDP", "GUSD",
  "USD1", "RLUSD", "BUSD", "USDD", "USDS", "EURC", "EURS", "USTC",
]);
export function isStable(symbol: string): boolean {
  return STABLE_SYMBOLS.has(symbol.toUpperCase());
}
