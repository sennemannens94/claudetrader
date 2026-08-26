// Demo/cache-fallback data. Wordt gebruikt wanneer CoinGecko/Binance rate-limited of onbereikbaar zijn,
// zodat de app altijd iets zinnigs toont (met een duidelijke "demo data" banner in de UI).
import type { CoinGeckoMarketCoin } from "./coingecko";

export const DEMO_GLOBAL = {
  totalMarketCapUsd: 2_450_000_000_000,
  btcDominance: 54.2,
  marketCapChange24h: 1.3,
};

export const DEMO_LARGE_CAP: CoinGeckoMarketCoin[] = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin", current_price: 64000, market_cap: 1_260_000_000_000, total_volume: 22_000_000_000, price_change_percentage_24h_in_currency: 1.2, price_change_percentage_7d_in_currency: 4.5, price_change_percentage_30d_in_currency: 9.1 },
  { id: "ethereum", symbol: "ETH", name: "Ethereum", current_price: 3450, market_cap: 415_000_000_000, total_volume: 11_000_000_000, price_change_percentage_24h_in_currency: 0.8, price_change_percentage_7d_in_currency: 6.2, price_change_percentage_30d_in_currency: 11.4 },
  { id: "binancecoin", symbol: "BNB", name: "BNB", current_price: 590, market_cap: 87_000_000_000, total_volume: 1_400_000_000, price_change_percentage_24h_in_currency: 0.4, price_change_percentage_7d_in_currency: 3.1, price_change_percentage_30d_in_currency: 5.6 },
  { id: "solana", symbol: "SOL", name: "Solana", current_price: 148, market_cap: 68_000_000_000, total_volume: 3_200_000_000, price_change_percentage_24h_in_currency: 3.5, price_change_percentage_7d_in_currency: 12.8, price_change_percentage_30d_in_currency: 22.3 },
  { id: "ripple", symbol: "XRP", name: "XRP", current_price: 0.62, market_cap: 34_000_000_000, total_volume: 1_100_000_000, price_change_percentage_24h_in_currency: -0.6, price_change_percentage_7d_in_currency: 1.4, price_change_percentage_30d_in_currency: -3.2 },
  { id: "cardano", symbol: "ADA", name: "Cardano", current_price: 0.45, market_cap: 16_000_000_000, total_volume: 420_000_000, price_change_percentage_24h_in_currency: 1.1, price_change_percentage_7d_in_currency: 5.9, price_change_percentage_30d_in_currency: 8.7 },
  { id: "avalanche-2", symbol: "AVAX", name: "Avalanche", current_price: 36, market_cap: 13_800_000_000, total_volume: 460_000_000, price_change_percentage_24h_in_currency: 2.0, price_change_percentage_7d_in_currency: 9.4, price_change_percentage_30d_in_currency: 14.2 },
  { id: "chainlink", symbol: "LINK", name: "Chainlink", current_price: 14.2, market_cap: 8_900_000_000, total_volume: 480_000_000, price_change_percentage_24h_in_currency: 1.8, price_change_percentage_7d_in_currency: 7.6, price_change_percentage_30d_in_currency: 10.9 },
  { id: "polkadot", symbol: "DOT", name: "Polkadot", current_price: 7.1, market_cap: 9_600_000_000, total_volume: 210_000_000, price_change_percentage_24h_in_currency: -1.2, price_change_percentage_7d_in_currency: -2.3, price_change_percentage_30d_in_currency: -6.1 },
  { id: "near", symbol: "NEAR", name: "NEAR Protocol", current_price: 6.8, market_cap: 7_500_000_000, total_volume: 320_000_000, price_change_percentage_24h_in_currency: 4.1, price_change_percentage_7d_in_currency: 15.3, price_change_percentage_30d_in_currency: 28.6 },
];

export const DEMO_SMALL_CAP: CoinGeckoMarketCoin[] = [
  { id: "injective-protocol", symbol: "INJ", name: "Injective", current_price: 24.5, market_cap: 2_200_000_000, total_volume: 95_000_000, price_change_percentage_24h_in_currency: 5.2, price_change_percentage_7d_in_currency: 18.4, price_change_percentage_30d_in_currency: 31.2 },
  { id: "sei-network", symbol: "SEI", name: "Sei", current_price: 0.52, market_cap: 1_450_000_000, total_volume: 68_000_000, price_change_percentage_24h_in_currency: 3.4, price_change_percentage_7d_in_currency: 14.1, price_change_percentage_30d_in_currency: 19.8 },
  { id: "jupiter-exchange-solana", symbol: "JUP", name: "Jupiter", current_price: 0.85, market_cap: 1_100_000_000, total_volume: 72_000_000, price_change_percentage_24h_in_currency: 6.1, price_change_percentage_7d_in_currency: 21.7, price_change_percentage_30d_in_currency: 9.4 },
  { id: "celestia", symbol: "TIA", name: "Celestia", current_price: 6.9, market_cap: 980_000_000, total_volume: 61_000_000, price_change_percentage_24h_in_currency: 2.8, price_change_percentage_7d_in_currency: 11.2, price_change_percentage_30d_in_currency: 17.6 },
  { id: "render-token", symbol: "RNDR", name: "Render", current_price: 5.4, market_cap: 2_100_000_000, total_volume: 88_000_000, price_change_percentage_24h_in_currency: 4.5, price_change_percentage_7d_in_currency: 16.9, price_change_percentage_30d_in_currency: 24.1 },
  { id: "fetch-ai", symbol: "FET", name: "Fetch.ai", current_price: 1.65, market_cap: 1_380_000_000, total_volume: 74_000_000, price_change_percentage_24h_in_currency: 3.9, price_change_percentage_7d_in_currency: 13.5, price_change_percentage_30d_in_currency: 20.3 },
  { id: "pyth-network", symbol: "PYTH", name: "Pyth Network", current_price: 0.42, market_cap: 720_000_000, total_volume: 32_000_000, price_change_percentage_24h_in_currency: 1.9, price_change_percentage_7d_in_currency: 8.3, price_change_percentage_30d_in_currency: 6.7 },
  { id: "ondo-finance", symbol: "ONDO", name: "Ondo", current_price: 0.68, market_cap: 980_000_000, total_volume: 41_000_000, price_change_percentage_24h_in_currency: 2.2, price_change_percentage_7d_in_currency: 9.8, price_change_percentage_30d_in_currency: 15.4 },
  { id: "secret", symbol: "SCRT", name: "Secret Network", current_price: 0.38, market_cap: 210_000_000, total_volume: 9_500_000, price_change_percentage_24h_in_currency: 1.1, price_change_percentage_7d_in_currency: 4.2, price_change_percentage_30d_in_currency: -2.1 },
  { id: "polymesh", symbol: "POLYX", name: "Polymesh", current_price: 0.19, market_cap: 165_000_000, total_volume: 6_200_000, price_change_percentage_24h_in_currency: 0.6, price_change_percentage_7d_in_currency: 2.9, price_change_percentage_30d_in_currency: 5.8 },
];

export const DEMO_BINANCE_LISTED_SYMBOLS = new Set([
  "BTC", "ETH", "BNB", "SOL", "XRP", "ADA", "AVAX", "LINK", "DOT", "NEAR",
  "INJ", "SEI", "JUP", "TIA", "RNDR", "FET", "PYTH", "ONDO", "SCRT", "POLYX",
]);

export const DEMO_FUTURES_SYMBOLS = new Set([
  "BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "ADAUSDT", "AVAXUSDT", "LINKUSDT", "DOTUSDT", "NEARUSDT",
  "INJUSDT", "SEIUSDT", "TIAUSDT", "RNDRUSDT", "FETUSDT",
]);

export interface DemoDaytradeSetup {
  pair: string;
  baseAsset: string;
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  rr: number;
  score: number;
  why: string;
  avoidWhen: string;
}

export const DEMO_DAYTRADE_SETUPS: DemoDaytradeSetup[] = [
  {
    pair: "SOLUSDT",
    baseAsset: "SOL",
    entryLow: 147.2,
    entryHigh: 148.1,
    stopLoss: 144.8,
    takeProfit1: 150.8,
    takeProfit2: 153.2,
    rr: 2.5,
    score: 81,
    why: "Volume ligt 2.1x boven het 20-candle gemiddelde en de prijs breekt boven de recente 15m-range met een higher-low op 1h.",
    avoidWhen: "Niet nemen als de prijs al ver boven de entry-zone staat (te laat). Niet nemen bij dunne orderbook of plotselinge volume-terugval.",
  },
  {
    pair: "INJUSDT",
    baseAsset: "INJ",
    entryLow: 24.1,
    entryHigh: 24.3,
    stopLoss: 23.4,
    takeProfit1: 25.2,
    takeProfit2: 25.9,
    rr: 2.5,
    score: 76,
    why: "Sterke 1h-structuur met opeenvolgende higher-lows en volume dat boven het gemiddelde blijft.",
    avoidWhen: "Niet nemen als de prijs al ver boven de entry-zone staat (te laat). Niet nemen bij dunne orderbook of plotselinge volume-terugval.",
  },
];
