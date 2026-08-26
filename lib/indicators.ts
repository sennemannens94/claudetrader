import type { Kline } from "./binance";

/** Relative Strength Index over de laatste `period` candles (Wilder-smoothing). */
export function rsi(closes: number[], period = 14): number | null {
  if (closes.length < period + 1) return null;
  let gains = 0;
  let losses = 0;
  for (let i = closes.length - period; i < closes.length; i++) {
    const diff = closes[i] - closes[i - 1];
    if (diff >= 0) gains += diff;
    else losses -= diff;
  }
  const avgGain = gains / period;
  const avgLoss = losses / period;
  if (avgLoss === 0) return 100;
  const rs = avgGain / avgLoss;
  return 100 - 100 / (1 + rs);
}

/** Average True Range over de laatste `period` candles. */
export function atr(klines: Kline[], period = 14): number | null {
  if (klines.length < period + 1) return null;
  const trueRanges: number[] = [];
  for (let i = 1; i < klines.length; i++) {
    const cur = klines[i];
    const prev = klines[i - 1];
    const tr = Math.max(
      cur.high - cur.low,
      Math.abs(cur.high - prev.close),
      Math.abs(cur.low - prev.close)
    );
    trueRanges.push(tr);
  }
  const last = trueRanges.slice(-period);
  return last.reduce((a, b) => a + b, 0) / last.length;
}

export function sma(values: number[], period: number): number | null {
  if (values.length < period) return null;
  const slice = values.slice(-period);
  return slice.reduce((a, b) => a + b, 0) / slice.length;
}

/** Volumespike: huidig volume gedeeld door het gemiddelde van de voorgaande `period` candles. */
export function volumeSpikeRatio(klines: Kline[], period = 20): number | null {
  if (klines.length < period + 1) return null;
  const current = klines[klines.length - 1].volume;
  const prior = klines.slice(-period - 1, -1).map((k) => k.volume);
  const avg = sma(prior, period);
  if (!avg || avg === 0) return null;
  return current / avg;
}

/** Detecteert een higher-low patroon in de laatste candles (eenvoudige swing-low vergelijking). */
export function hasHigherLow(klines: Kline[], lookback = 10): boolean {
  if (klines.length < lookback + 2) return false;
  const recent = klines.slice(-lookback);
  const mid = Math.floor(recent.length / 2);
  const firstHalfLow = Math.min(...recent.slice(0, mid).map((k) => k.low));
  const secondHalfLow = Math.min(...recent.slice(mid).map((k) => k.low));
  return secondHalfLow > firstHalfLow;
}

/** Hoogste `high` van de candles vóór de laatste candle (het niveau dat een breakout doorbreekt). */
export function rangeHigh(klines: Kline[], lookback = 20): number | null {
  if (klines.length < lookback + 1) return null;
  const prior = klines.slice(-lookback - 1, -1);
  return Math.max(...prior.map((k) => k.high));
}

/** Detecteert een break boven het hoogste punt van de voorgaande candles (excl. de laatste). */
export function isRangeBreakout(klines: Kline[], lookback = 20): boolean {
  const high = rangeHigh(klines, lookback);
  if (high === null) return false;
  const last = klines[klines.length - 1];
  return last.close > high;
}
