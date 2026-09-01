import { getAllTickers24h, getKlinesRange, type Kline } from "./binance";
import { isStable } from "./coingecko";
import { analyzeDaytradeSetup } from "./daytrade";
import { simulateForward, type SimulatedTradeOutcome } from "./tradeSimulation";
import { getSettings } from "./settings";

const DEFAULT_PAIR_COUNT = 8;
const DEFAULT_DAYS = 14;
const MAX_DAYS = 30;
const LOOKBACK_CANDLES = 60; // zelfde venster als de live daytrade-scanner gebruikt
const SIGNAL_COOLDOWN_BARS = 8; // 2 uur bij 15m-candles, zelfde als de live DAYTRADE_SETUP-cooldown

export interface BacktestSignal {
  pair: string;
  signalTime: string;
  score: number;
  rr: number;
  entrySignalPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  outcome: SimulatedTradeOutcome;
}

export interface BacktestSummary {
  signalCount: number;
  winRatePct: number | null;
  avgR: number | null;
  totalPnlUsd: number;
  profitFactor: number | null;
}

export interface BacktestResult {
  signals: BacktestSignal[];
  summary: BacktestSummary;
  pairsScanned: string[];
  daysScanned: number;
}

async function resolveDefaultPairs(count: number): Promise<string[]> {
  const tickers = await getAllTickers24h();
  return tickers
    .filter((t) => t.symbol.endsWith("USDT"))
    .filter((t) => !isStable(t.symbol.replace("USDT", "")))
    .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
    .slice(0, count)
    .map((t) => t.symbol);
}

/** Vindt, voor een 15m-candle op tijdstip `t`, het venster van de laatste `window` 1h-candles die op of vóór `t` gesloten zijn. */
function alignedHourlyWindow(klines1h: Kline[], hourlyCursor: { index: number }, targetCloseTime: number, window: number): Kline[] {
  while (hourlyCursor.index < klines1h.length && klines1h[hourlyCursor.index].closeTime <= targetCloseTime) {
    hourlyCursor.index++;
  }
  const end = hourlyCursor.index;
  const start = Math.max(0, end - window);
  return klines1h.slice(start, end);
}

async function backtestPair(pair: string, startTime: number, endTime: number, settings: ReturnType<typeof getSettings>): Promise<BacktestSignal[]> {
  const [klines15m, klines1h] = await Promise.all([
    getKlinesRange(pair, "15m", startTime, endTime),
    getKlinesRange(pair, "1h", startTime, endTime),
  ]);
  if (klines15m.length < LOOKBACK_CANDLES + 1) return [];

  const maxBars = Math.max(4, Math.round((settings.paper_auto_expire_hours_daytrade * 60) / 15));
  const signals: BacktestSignal[] = [];
  const hourlyCursor = { index: 0 };
  let cooldownUntil = 0;

  for (let i = LOOKBACK_CANDLES; i < klines15m.length - 1; i++) {
    const current = klines15m[i];

    // De hourly-cursor moet ook tijdens cooldown blijven meelopen, anders raakt de aligned
    // 1h-window achter zodra we straks weer signalen gaan checken.
    const window1h = alignedHourlyWindow(klines1h, hourlyCursor, current.closeTime, LOOKBACK_CANDLES);
    if (i < cooldownUntil) continue;

    const window15m = klines15m.slice(i - LOOKBACK_CANDLES + 1, i + 1);
    const analysis = analyzeDaytradeSetup(window15m, window1h);
    if (!analysis) continue;

    const futureCandles = klines15m.slice(i + 1);
    const outcome = simulateForward({
      entrySignalPrice: analysis.entryLow,
      stopLoss: analysis.stopLoss,
      takeProfit1: analysis.takeProfit1,
      takeProfit2: analysis.takeProfit2,
      sizeQuoteUsd: settings.paper_default_size_usd,
      feesBps: settings.paper_fees_bps,
      slippageBps: settings.paper_slippage_bps,
      futureCandles,
      maxBars,
    });

    signals.push({
      pair,
      signalTime: new Date(current.closeTime).toISOString(),
      score: analysis.score,
      rr: analysis.rr,
      entrySignalPrice: analysis.entryLow,
      stopLoss: analysis.stopLoss,
      takeProfit1: analysis.takeProfit1,
      takeProfit2: analysis.takeProfit2,
      outcome,
    });

    cooldownUntil = i + SIGNAL_COOLDOWN_BARS;
  }

  return signals;
}

function summarize(signals: BacktestSignal[]): BacktestSummary {
  const signalCount = signals.length;
  if (signalCount === 0) {
    return { signalCount: 0, winRatePct: null, avgR: null, totalPnlUsd: 0, profitFactor: null };
  }
  const wins = signals.filter((s) => s.outcome.pnlUsd >= 0);
  const losses = signals.filter((s) => s.outcome.pnlUsd < 0);
  const totalPnlUsd = signals.reduce((sum, s) => sum + s.outcome.pnlUsd, 0);
  const avgR = signals.reduce((sum, s) => sum + s.outcome.rMultiple, 0) / signalCount;
  const grossWin = wins.reduce((sum, s) => sum + s.outcome.pnlUsd, 0);
  const grossLoss = Math.abs(losses.reduce((sum, s) => sum + s.outcome.pnlUsd, 0));

  return {
    signalCount,
    winRatePct: (wins.length / signalCount) * 100,
    avgR,
    totalPnlUsd,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
  };
}

/** Speelt de daytrade-heuristiek (lib/daytrade.ts, ongewijzigd) af over historische Binance-klines. */
export async function runDaytradeBacktest(params: { pairs?: string[]; days?: number }): Promise<BacktestResult> {
  const settings = getSettings();
  const days = Math.min(MAX_DAYS, Math.max(1, params.days ?? DEFAULT_DAYS));
  const pairs = params.pairs && params.pairs.length > 0 ? params.pairs : await resolveDefaultPairs(DEFAULT_PAIR_COUNT);

  const now = Date.now();
  const endTime = now;
  const startTime = now - (days + 2) * 24 * 60 * 60 * 1000; // +2 dagen lookback-buffer

  const allSignals: BacktestSignal[] = [];
  for (const pair of pairs) {
    try {
      const signals = await backtestPair(pair, startTime, endTime, settings);
      allSignals.push(...signals);
    } catch {
      continue; // sla dit paar over bij een tijdelijke fout en ga door met de rest
    }
  }

  allSignals.sort((a, b) => new Date(a.signalTime).getTime() - new Date(b.signalTime).getTime());

  return {
    signals: allSignals,
    summary: summarize(allSignals),
    pairsScanned: pairs,
    daysScanned: days,
  };
}
