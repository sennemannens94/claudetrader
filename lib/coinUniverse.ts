import { getAllTickers24h, getExchangeInfo, getFuturesSymbols, toUsdtPair } from "./binance";
import { getGlobalMarket, getTopMarkets, guessCategory, isStable, type CoinGeckoMarketCoin } from "./coingecko";
import {
  DEMO_BINANCE_LISTED_SYMBOLS,
  DEMO_FUTURES_SYMBOLS,
  DEMO_GLOBAL,
  DEMO_LARGE_CAP,
  DEMO_SMALL_CAP,
} from "./demoData";
import type { Settings } from "./settings";

export interface UniverseCoin {
  id: string;
  symbol: string;
  name: string;
  price: number;
  marketCap: number;
  volume24h: number;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  category: string;
  universe: "large" | "small";
  binanceSymbol: string | null;
  binanceListed: boolean;
  binanceFutures: boolean;
  confidence: "hoog" | "laag";
}

export interface UniverseResult {
  coins: UniverseCoin[];
  source: "live" | "demo";
  global: { totalMarketCapUsd: number; btcDominance: number; marketCapChange24h: number };
}

function fromCgCoin(
  c: CoinGeckoMarketCoin,
  universe: "large" | "small",
  binanceSet: Set<string>,
  futuresSet: Set<string>
): UniverseCoin {
  const binanceSymbol = binanceSet.has(c.symbol) ? toUsdtPair(c.symbol) : null;
  return {
    id: c.id,
    symbol: c.symbol,
    name: c.name,
    price: c.current_price,
    marketCap: c.market_cap,
    volume24h: c.total_volume,
    change24h: c.price_change_percentage_24h_in_currency ?? null,
    change7d: c.price_change_percentage_7d_in_currency ?? null,
    change30d: c.price_change_percentage_30d_in_currency ?? null,
    category: guessCategory(c.symbol),
    universe,
    binanceSymbol,
    binanceListed: binanceSymbol !== null,
    binanceFutures: binanceSymbol !== null && futuresSet.has(binanceSymbol),
    confidence: "hoog",
  };
}

/**
 * Bouwt de twee coin-universums (large/reliable + smaller-but-listed) op basis van live
 * CoinGecko + Binance data. Valt terug op demo-data als een van beide bronnen faalt,
 * zodat de app altijd bruikbare content toont (met een zichtbare banner).
 */
export async function buildCoinUniverse(settings: Settings): Promise<UniverseResult> {
  try {
    const [markets, global, exchangeSymbols, tickers, futuresSet] = await Promise.all([
      getTopMarkets(250, 2),
      getGlobalMarket(),
      getExchangeInfo(),
      getAllTickers24h(),
      getFuturesSymbols(),
    ]);

    const binanceBaseAssets = new Set(
      exchangeSymbols.filter((s) => s.status === "TRADING" && s.isSpotTradingAllowed).map((s) => s.baseAsset)
    );
    const tickerBySymbol = new Map(tickers.map((t) => [t.symbol, t]));

    const filtered = markets.filter((c) => !(settings.exclude_stables && isStable(c.symbol)));

    const largeCap = filtered
      .filter((c) => c.market_cap >= settings.min_market_cap && c.total_volume >= settings.min_24h_volume)
      .filter((c) => (settings.include_btc ? true : c.symbol !== "BTC"))
      .slice(0, 120)
      .map((c) => fromCgCoin(c, "large", binanceBaseAssets, futuresSet));

    const mappedSymbols = new Set(largeCap.map((c) => c.symbol));

    const smallCapFromCg = filtered
      .filter(
        (c) =>
          c.market_cap >= 50_000_000 &&
          c.market_cap <= settings.max_market_cap_small &&
          binanceBaseAssets.has(c.symbol) &&
          !mappedSymbols.has(c.symbol)
      )
      .filter((c) => {
        const ticker = tickerBySymbol.get(toUsdtPair(c.symbol));
        const binanceVolume = ticker ? parseFloat(ticker.quoteVolume) : c.total_volume;
        return binanceVolume >= 5_000_000;
      })
      .map((c) => fromCgCoin(c, "small", binanceBaseAssets, futuresSet));

    // Binance-listed symbolen die niet in de CoinGecko top-500 zaten: toon met lagere confidence
    // i.p.v. ze te negeren, zoals gevraagd ("mapping faalt -> toon Binance symbol toch").
    const cgSymbolSet = new Set(markets.map((c) => c.symbol));
    const unmapped: UniverseCoin[] = [];
    for (const base of binanceBaseAssets) {
      if (cgSymbolSet.has(base)) continue;
      if (settings.exclude_stables && isStable(base)) continue;
      const pair = toUsdtPair(base);
      const ticker = tickerBySymbol.get(pair);
      if (!ticker) continue;
      const quoteVolume = parseFloat(ticker.quoteVolume);
      if (quoteVolume < 5_000_000) continue;
      unmapped.push({
        id: `binance-${base.toLowerCase()}`,
        symbol: base,
        name: base,
        price: parseFloat(ticker.lastPrice),
        marketCap: 0,
        volume24h: quoteVolume,
        change24h: parseFloat(ticker.priceChangePercent),
        change7d: null,
        change30d: null,
        category: guessCategory(base),
        universe: "small",
        binanceSymbol: pair,
        binanceListed: true,
        binanceFutures: futuresSet.has(pair),
        confidence: "laag",
      });
    }

    const coins = [...largeCap, ...smallCapFromCg, ...unmapped.slice(0, 25)];

    return { coins, source: "live", global };
  } catch {
    return buildDemoUniverse();
  }
}

export function buildDemoUniverse(): UniverseResult {
  const futuresSet = DEMO_FUTURES_SYMBOLS;
  const coins: UniverseCoin[] = [
    ...DEMO_LARGE_CAP.map((c) => fromCgCoin(c, "large", DEMO_BINANCE_LISTED_SYMBOLS, futuresSet)),
    ...DEMO_SMALL_CAP.map((c) => fromCgCoin(c, "small", DEMO_BINANCE_LISTED_SYMBOLS, futuresSet)),
  ];
  return { coins, source: "demo", global: DEMO_GLOBAL };
}
