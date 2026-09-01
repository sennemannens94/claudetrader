import type { Kline } from "./binance";

/** Slippage maakt een long-entry duurder en een long-exit goedkoper (lagere opbrengst) — altijd in het nadeel van de simulatie, zoals in echte handel. */
export function computeFillPrice(rawPrice: number, slippageBps: number, direction: "entry" | "exit"): number {
  const factor = direction === "entry" ? 1 + slippageBps / 10000 : 1 - slippageBps / 10000;
  return rawPrice * factor;
}

export function feeUsd(notionalUsd: number, feesBps: number): number {
  return notionalUsd * (feesBps / 10000);
}

/** Puur, testbare functie: bij twijfel binnen dezelfde candle wint de stop-loss altijd. */
export function resolveCandleHit(
  candle: { high: number; low: number },
  levels: { stopLoss: number; targetPrice: number }
): "sl" | "tp" | null {
  const hitSl = candle.low <= levels.stopLoss;
  const hitTp = candle.high >= levels.targetPrice;
  if (hitSl) return "sl"; // SL wint altijd bij twijfel, ook als TP in dezelfde candle geraakt werd
  if (hitTp) return "tp";
  return null;
}

export interface SimulatedTradeOutcome {
  entryFillPrice: number;
  tp1Hit: boolean;
  tp1FillPrice: number | null;
  closeReason: "tp2" | "stop" | "be_stop" | "expired";
  closePrice: number;
  pnlUsd: number;
  rMultiple: number;
  mfePct: number;
  maePct: number;
  barsToResolve: number;
}

/**
 * Speelt een long-trade volledig af tegen een reeks toekomstige candles, met dezelfde regels
 * als de live paper-engine (lib/paperTrade.ts): TP1 sluit 50% en zet de stop naar break-even,
 * SL wint bij twijfel binnen dezelfde candle, entry-fee wordt eenmalig geheven, exit-fee per
 * sluitmoment op het dan gesloten deel. Puur en synchroon — geschikt voor backtesting, waar de
 * hele toekomst al bekend is en er niet candle-voor-candle op hoeft te worden gewacht.
 */
export function simulateForward(params: {
  entrySignalPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  sizeQuoteUsd: number;
  feesBps: number;
  slippageBps: number;
  futureCandles: Kline[];
  maxBars: number;
}): SimulatedTradeOutcome {
  const entryFillPrice = computeFillPrice(params.entrySignalPrice, params.slippageBps, "entry");
  const entryFee = feeUsd(params.sizeQuoteUsd, params.feesBps);

  let realizedPnl = -entryFee;
  let remainingFraction = 1;
  let breakevenActive = false;
  let tp1Hit = false;
  let tp1FillPrice: number | null = null;
  let mfePct = 0;
  let maePct = 0;

  function riskUsd(): number {
    return (params.sizeQuoteUsd * (entryFillPrice - params.stopLoss)) / entryFillPrice;
  }

  const candlesToScan = params.futureCandles.slice(0, params.maxBars);

  for (let i = 0; i < candlesToScan.length; i++) {
    const k = candlesToScan[i];
    const favorable = ((k.high - entryFillPrice) / entryFillPrice) * 100;
    const adverse = ((k.low - entryFillPrice) / entryFillPrice) * 100;
    if (favorable > mfePct) mfePct = favorable;
    if (adverse < maePct) maePct = adverse;

    // Eén candle kan in theorie meerdere niveaus na elkaar raken (bv. TP1 én TP2 in dezelfde grote
    // candle) — na een TP1-partial dus dezelfde candle opnieuw checken tegen de nieuwe break-even-SL
    // en TP2, i.p.v. meteen naar de volgende candle te gaan (anders wordt een TP2 in diezelfde candle
    // gemist). Blijkt die break-even-SL óók binnen deze candle ambigu geraakt: SL wint weer, zelfde
    // worst-case-aanname als bij de oorspronkelijke SL/TP1-twijfel.
    for (;;) {
      const effectiveSl = breakevenActive ? entryFillPrice : params.stopLoss;
      const targetPrice = tp1Hit ? params.takeProfit2 : params.takeProfit1;
      const hit = resolveCandleHit({ high: k.high, low: k.low }, { stopLoss: effectiveSl, targetPrice });
      if (!hit) break;

      if (hit === "sl") {
        const fillPrice = computeFillPrice(effectiveSl, params.slippageBps, "exit");
        const portionUsd = params.sizeQuoteUsd * remainingFraction;
        const netPnl = (portionUsd * (fillPrice - entryFillPrice)) / entryFillPrice - feeUsd(portionUsd, params.feesBps);
        realizedPnl += netPnl;
        const r = riskUsd();
        return {
          entryFillPrice,
          tp1Hit,
          tp1FillPrice,
          closeReason: tp1Hit ? "be_stop" : "stop",
          closePrice: fillPrice,
          pnlUsd: realizedPnl,
          rMultiple: r > 0 ? realizedPnl / r : 0,
          mfePct,
          maePct,
          barsToResolve: i + 1,
        };
      }

      // hit === "tp"
      if (!tp1Hit) {
        const fillPrice = computeFillPrice(targetPrice, params.slippageBps, "exit");
        const portionUsd = params.sizeQuoteUsd * 0.5;
        const netPnl = (portionUsd * (fillPrice - entryFillPrice)) / entryFillPrice - feeUsd(portionUsd, params.feesBps);
        realizedPnl += netPnl;
        remainingFraction = 0.5;
        breakevenActive = true;
        tp1Hit = true;
        tp1FillPrice = fillPrice;
        continue; // zelfde candle opnieuw checken tegen de nieuwe break-even-SL / TP2
      }

      const fillPrice = computeFillPrice(targetPrice, params.slippageBps, "exit");
      const portionUsd = params.sizeQuoteUsd * remainingFraction;
      const netPnl = (portionUsd * (fillPrice - entryFillPrice)) / entryFillPrice - feeUsd(portionUsd, params.feesBps);
      realizedPnl += netPnl;
      const r = riskUsd();
      return {
        entryFillPrice,
        tp1Hit,
        tp1FillPrice,
        closeReason: "tp2",
        closePrice: fillPrice,
        pnlUsd: realizedPnl,
        rMultiple: r > 0 ? realizedPnl / r : 0,
        mfePct,
        maePct,
        barsToResolve: i + 1,
      };
    }
  }

  // Niets geraakt binnen maxBars: sluit tegen de laatste bekende candle-close (mirrors auto-expire).
  const lastClose = candlesToScan.length > 0 ? candlesToScan[candlesToScan.length - 1].close : params.entrySignalPrice;
  const fillPrice = computeFillPrice(lastClose, params.slippageBps, "exit");
  const portionUsd = params.sizeQuoteUsd * remainingFraction;
  const netPnl = (portionUsd * (fillPrice - entryFillPrice)) / entryFillPrice - feeUsd(portionUsd, params.feesBps);
  realizedPnl += netPnl;
  const r = riskUsd();
  return {
    entryFillPrice,
    tp1Hit,
    tp1FillPrice,
    closeReason: "expired",
    closePrice: fillPrice,
    pnlUsd: realizedPnl,
    rMultiple: r > 0 ? realizedPnl / r : 0,
    mfePct,
    maePct,
    barsToResolve: candlesToScan.length,
  };
}
