import type { Kline } from "./binance";
import { atr, hasHigherLow, isRangeBreakout, rangeHigh, rsi, volumeSpikeRatio } from "./indicators";

export interface DaytradeAnalysis {
  score: number;
  breakdown: { label: string; points: number; max: number }[];
  direction: "long" | "short";
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  rr: number;
  tooLate: boolean;
  reasons: string[];
  avoidReasons: string[];
}

const MIN_SCORE = 72;
const MIN_RR = 1.8;

/**
 * Analyseert 15m/1h klines voor een long-first daytrade-setup.
 * Retourneert null als de setup de minimale kwaliteitsdrempel (score/R:R) niet haalt,
 * of als de huidige prijs te ver van de entry-zone af staat ("te laat").
 */
export function analyzeDaytradeSetup(
  klines15m: Kline[],
  klines1h: Kline[]
): DaytradeAnalysis | null {
  if (klines15m.length < 25 || klines1h.length < 25) return null;

  const lastClose = klines15m[klines15m.length - 1].close;
  const closes15m = klines15m.map((k) => k.close);
  const closes1h = klines1h.map((k) => k.close);

  const volSpike = volumeSpikeRatio(klines15m, 20) ?? 1;
  const breakout = isRangeBreakout(klines15m, 20);
  const higherLow = hasHigherLow(klines15m, 12) || hasHigherLow(klines1h, 8);
  const rsi15 = rsi(closes15m, 14) ?? 50;
  const rsi1h = rsi(closes1h, 14) ?? 50;
  const atr15 = atr(klines15m, 14);

  const reasons: string[] = [];
  const avoidReasons: string[] = [];

  const breakdown: { label: string; points: number; max: number }[] = [];

  // Volume spike vs 20-periode gemiddelde (max 25)
  const volumePoints = Math.min(25, Math.max(0, (volSpike - 1) * 20));
  breakdown.push({ label: "Volumespike vs 20-periode gemiddelde", points: round1(volumePoints), max: 25 });
  if (volSpike >= 1.5) reasons.push(`Volume ligt ${volSpike.toFixed(1)}x boven het 20-candle gemiddelde`);

  // Break of range / higher low (max 30)
  let structurePoints = 0;
  if (breakout) {
    structurePoints += 20;
    reasons.push("Prijs breekt boven de recente 20-candle range");
  }
  if (higherLow) {
    structurePoints += 10;
    reasons.push("Higher-low patroon zichtbaar op 15m/1h");
  }
  breakdown.push({ label: "Break of range / higher low", points: structurePoints, max: 30 });

  // RSI niet hopeloos overbought (max 25)
  let rsiPoints = 0;
  if (rsi15 < 78 && rsi1h < 75) {
    rsiPoints = 25 - Math.max(0, rsi15 - 55) * 0.6;
    rsiPoints = Math.max(5, Math.min(25, rsiPoints));
  } else {
    avoidReasons.push("RSI is hopeloos overbought, te extended voor een nieuwe long");
  }
  breakdown.push({ label: "RSI-ruimte (niet overbought)", points: round1(rsiPoints), max: 25 });

  // Liquiditeit/consistentie via ATR beschikbaarheid (max 20) - proxy voor genoeg databreedte
  const atrPoints = atr15 ? 20 : 0;
  breakdown.push({ label: "Volatiliteit meetbaar (ATR beschikbaar)", points: atrPoints, max: 20 });

  const rawScore = breakdown.reduce((s, b) => s + b.points, 0);
  const score = Math.max(0, Math.min(100, round1(rawScore)));

  if (!atr15 || atr15 <= 0) return null;

  const direction: "long" = "long";
  // Bij een breakout ankeren we de entry-zone op het gebroken niveau (niet op de laatste candle
  // zelf), zodat "afstand tot entry" ook echt iets kan meten. Zonder breakout gebruiken we de
  // laatste prijs als referentie.
  const referenceLevel = breakout ? rangeHigh(klines15m, 20) ?? lastClose : lastClose;
  const entryLow = referenceLevel * 0.997;
  const entryHigh = referenceLevel * 1.003;
  const slDistance = atr15 * 1.5;
  const stopLoss = entryLow - slDistance;
  const riskPerUnit = entryLow - stopLoss;
  const takeProfit1 = entryLow + riskPerUnit * 1.5;
  const takeProfit2 = entryLow + riskPerUnit * 2.5;
  // R/R wordt beoordeeld op TP2 (2.5R volgens de vaste SL/TP-formule); dit is de doorslaggevende
  // maatstaf voor "is deze trade de moeite waard", TP1 is slechts een tussenstop.
  const rr = riskPerUnit > 0 ? (takeProfit2 - entryLow) / riskPerUnit : 0;

  // Afstand tot entry: als de prijs al >0.6% boven de entry-zone zit, is de trade "te laat"
  const distanceToEntryPct = ((lastClose - entryHigh) / entryHigh) * 100;
  const tooLate = distanceToEntryPct > 0.6;
  if (tooLate) avoidReasons.push("Prijs staat al meer dan 0,6% boven de entry-zone: te laat ingestapt");

  if (volSpike < 1.1) avoidReasons.push("Lage liquiditeit/volume: geen duidelijke volume-bevestiging");

  if (score < MIN_SCORE || rr < MIN_RR || tooLate) {
    return null;
  }

  return {
    score,
    breakdown,
    direction,
    entryLow: round(entryLow),
    entryHigh: round(entryHigh),
    stopLoss: round(stopLoss),
    takeProfit1: round(takeProfit1),
    takeProfit2: round(takeProfit2),
    rr: round1(rr),
    tooLate,
    reasons,
    avoidReasons,
  };
}

export { MIN_SCORE as DAYTRADE_MIN_SCORE, MIN_RR as DAYTRADE_MIN_RR };

function round(n: number): number {
  if (n >= 100) return Math.round(n * 100) / 100;
  if (n >= 1) return Math.round(n * 10000) / 10000;
  return Math.round(n * 1e8) / 1e8;
}
function round1(n: number): number {
  return Math.round(n * 10) / 10;
}
