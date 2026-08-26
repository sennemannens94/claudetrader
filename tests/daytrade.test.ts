import { describe, expect, it } from "vitest";
import { analyzeDaytradeSetup, DAYTRADE_MIN_RR, DAYTRADE_MIN_SCORE } from "../lib/daytrade";
import type { Kline } from "../lib/binance";

/**
 * Bouwt een candle-reeks met:
 * - 20 rustige "filler"-candles (vlak, normaal volume) zodat de 20-periode gemiddeldes stabiel zijn
 * - 14 candles die een lichte, wisselende uptrend vormen (voor een realistische RSI, geen 100)
 * - een laatste candle die net boven de voorgaande range-high sluit met een volumespike (breakout)
 */
function buildBreakoutKlines(totalLength = 30): Kline[] {
  const diffs = [1.3, -0.7, 1.3, -0.7, 1.3, -0.7, 1.3, -0.7, 1.3, -0.7, 1.3, -0.7, 1.3, 0.6];
  const closes: number[] = [100];
  for (const d of diffs) closes.push(closes[closes.length - 1] + d);

  const klines: Kline[] = [];
  const fillerCount = totalLength - closes.length;
  for (let i = 0; i < fillerCount; i++) {
    klines.push({ openTime: i, open: 99.5, high: 100.3, low: 99.2, close: 100, volume: 100, closeTime: i });
  }
  for (let i = 0; i < closes.length; i++) {
    const close = closes[i];
    const open = i === 0 ? 100 : closes[i - 1];
    const high = Math.max(open, close) + 0.3;
    const low = Math.min(open, close) - 0.3;
    const volume = i === closes.length - 1 ? 600 : 100; // laatste candle = breakout met volumespike
    const t = 1000 + i;
    klines.push({ openTime: t, open, high, low, close, volume, closeTime: t });
  }
  return klines;
}

function buildFlatKlines(n = 30): Kline[] {
  return Array.from({ length: n }, (_, i) => ({
    openTime: i,
    open: 100,
    high: 100.2,
    low: 99.8,
    close: 100,
    volume: 100,
    closeTime: i,
  }));
}

describe("analyzeDaytradeSetup", () => {
  it("herkent een geldige breakout-setup met R/R >= 1.8 en score >= 72", () => {
    const klines15m = buildBreakoutKlines(30);
    const klines1h = buildBreakoutKlines(30);

    const result = analyzeDaytradeSetup(klines15m, klines1h);

    expect(result).not.toBeNull();
    if (!result) return;
    expect(result.score).toBeGreaterThanOrEqual(DAYTRADE_MIN_SCORE);
    expect(result.rr).toBeGreaterThanOrEqual(DAYTRADE_MIN_RR);
    expect(result.tooLate).toBe(false);
    expect(result.direction).toBe("long");
    expect(result.stopLoss).toBeLessThan(result.entryLow);
    expect(result.takeProfit1).toBeGreaterThan(result.entryLow);
    expect(result.takeProfit2).toBeGreaterThan(result.takeProfit1);
    // TP1 = 1.5R, TP2 = 2.5R volgens de vaste SL/TP-formule (ruime precisie: entryLow/stopLoss/TP
    // worden onafhankelijk van elkaar afgerond, dus een kleine afrondingsverschuiving is normaal)
    const risk = result.entryLow - result.stopLoss;
    expect(result.takeProfit1).toBeCloseTo(result.entryLow + risk * 1.5, 1);
    expect(result.takeProfit2).toBeCloseTo(result.entryLow + risk * 2.5, 1);
  });

  it("retourneert null voor een vlakke markt zonder breakout of volume-bevestiging", () => {
    const result = analyzeDaytradeSetup(buildFlatKlines(30), buildFlatKlines(30));
    expect(result).toBeNull();
  });

  it("retourneert null bij te weinig candles", () => {
    const result = analyzeDaytradeSetup(buildBreakoutKlines(30).slice(0, 10), buildFlatKlines(10));
    expect(result).toBeNull();
  });
});
