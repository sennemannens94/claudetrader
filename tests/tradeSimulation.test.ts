import { describe, expect, it } from "vitest";
import { simulateForward } from "../lib/tradeSimulation";
import type { Kline } from "../lib/binance";

function candle(high: number, low: number, close?: number): Kline {
  return { openTime: 0, open: (high + low) / 2, high, low, close: close ?? (high + low) / 2, volume: 100, closeTime: 0 };
}

const BASE = {
  entrySignalPrice: 100,
  stopLoss: 95,
  takeProfit1: 105,
  takeProfit2: 110,
  sizeQuoteUsd: 1000,
  feesBps: 10,
  slippageBps: 5,
  maxBars: 20,
};

describe("simulateForward", () => {
  it("verwerkt TP1 én TP2 binnen dezelfde candle als de low nooit de break-even-SL bedreigt", () => {
    // low=101 blijft boven zowel de originele SL (95) als de break-even-prijs (~100.05 na slippage),
    // dus geen ambiguïteit: TP1 wordt genomen, en binnen diezelfde candle ook TP2 (high=111).
    const outcome = simulateForward({ ...BASE, futureCandles: [candle(111, 101)] });
    expect(outcome.closeReason).toBe("tp2");
    expect(outcome.tp1Hit).toBe(true);
    expect(outcome.pnlUsd).toBeGreaterThan(0);
  });

  it("worst-case binnen dezelfde candle: als de low ná TP1 ook de break-even-SL raakt, wint die SL (geen TP2)", () => {
    // low=99 ligt onder de break-even-prijs (~100.05), dus zodra TP1 binnen deze candle is verwerkt
    // wordt diezelfde candle opnieuw gecheckt en wint de break-even-stop — consistent met de
    // "SL wint bij twijfel"-regel die ook voor de oorspronkelijke SL/TP1-twijfel geldt.
    const outcome = simulateForward({ ...BASE, futureCandles: [candle(111, 99)] });
    expect(outcome.tp1Hit).toBe(true);
    expect(outcome.closeReason).toBe("be_stop");
  });

  it("sluit op stop-loss als alleen de SL geraakt wordt", () => {
    const outcome = simulateForward({ ...BASE, futureCandles: [candle(102, 90)] });
    expect(outcome.closeReason).toBe("stop");
    expect(outcome.tp1Hit).toBe(false);
    expect(outcome.pnlUsd).toBeLessThan(0);
  });

  it("TP1 op candle 1 (break-even actief), daarna break-even-stop op candle 2", () => {
    const outcome = simulateForward({
      ...BASE,
      futureCandles: [candle(106, 101), candle(101, 94)], // candle 2 raakt de break-even-SL (~entry), niet de originele SL
    });
    expect(outcome.tp1Hit).toBe(true);
    expect(outcome.closeReason).toBe("be_stop");
    // TP1 ligt op 5R afstand van de entry, dus de winst op die eerste 50% overtreft ruim het kleine
    // (fee-gedreven) verlies van de resterende 50% die zo goed als op break-even sluit.
    expect(outcome.pnlUsd).toBeGreaterThan(15);
    expect(outcome.pnlUsd).toBeLessThan(30);
  });

  it("TP1 op candle 1, TP2 op candle 2 (verspreid over meerdere candles)", () => {
    const outcome = simulateForward({
      ...BASE,
      futureCandles: [candle(106, 101), candle(111, 106)],
    });
    expect(outcome.closeReason).toBe("tp2");
    expect(outcome.tp1Hit).toBe(true);
    expect(outcome.barsToResolve).toBe(2);
    expect(outcome.pnlUsd).toBeGreaterThan(0);
  });

  it("SL wint bij twijfel: een candle die zowel SL als TP1 raakt sluit als stop", () => {
    const outcome = simulateForward({ ...BASE, futureCandles: [candle(106, 90)] });
    expect(outcome.closeReason).toBe("stop");
  });

  it("sluit als 'expired' als binnen maxBars niets geraakt wordt", () => {
    const flatCandles: Kline[] = Array.from({ length: 5 }, () => candle(102, 98, 100));
    const outcome = simulateForward({ ...BASE, maxBars: 5, futureCandles: flatCandles });
    expect(outcome.closeReason).toBe("expired");
    expect(outcome.barsToResolve).toBe(5);
  });

  it("verrekent slippage: entryFillPrice ligt boven de signaalprijs voor een long", () => {
    const outcome = simulateForward({ ...BASE, futureCandles: [candle(111, 99)] });
    expect(outcome.entryFillPrice).toBeGreaterThan(BASE.entrySignalPrice);
  });

  it("houdt MFE/MAE bij over de gescande candles", () => {
    const outcome = simulateForward({
      ...BASE,
      maxBars: 3,
      futureCandles: [candle(103, 97, 100), candle(104, 96, 100), candle(101, 99, 100)],
    });
    expect(outcome.mfePct).toBeGreaterThan(0);
    expect(outcome.maePct).toBeLessThan(0);
  });
});
