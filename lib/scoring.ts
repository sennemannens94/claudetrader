export interface SwingInput {
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  volume24h: number;
  marketCap: number;
  isBinanceListed: boolean;
  category: string;
}

export interface ScoreBreakdownItem {
  label: string;
  points: number;
  max: number;
}

export interface SwingScoreResult {
  score: number;
  breakdown: ScoreBreakdownItem[];
  penalties: ScoreBreakdownItem[];
}

const NARRATIVE_BONUS_CATEGORIES = new Set(["AI", "DeFi", "L1", "RWA", "privacy", "oracle"]);

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/** Zet een procentuele verandering om naar een 0-1 score via een clamp-range, zodat extreme uitschieters niet domineren. */
function normalizePct(pct: number | null, min: number, max: number): number {
  if (pct === null || Number.isNaN(pct)) return 0.4; // onbekend = neutraal-laag
  return clamp((pct - min) / (max - min), 0, 1);
}

/**
 * Berekent de SwingScore (0-100) met transparante, per-onderdeel puntentelling
 * zodat de UI exact kan tonen waar de score vandaan komt.
 */
export function computeSwingScore(input: SwingInput): SwingScoreResult {
  const momentum7d = normalizePct(input.change7d, -15, 40) * 30;
  const momentum30d = normalizePct(input.change30d, -25, 80) * 20;

  const relVolume = input.marketCap > 0 ? input.volume24h / input.marketCap : 0;
  const relVolumeScore = clamp(relVolume / 0.25, 0, 1) * 15;

  const liquidityScore = (input.isBinanceListed ? 1 : 0.4) * 10;

  // Trendkwaliteit: beloont consistente 7d + 30d beweging in dezelfde richting (geen eenmalige piek)
  const trendConsistency =
    input.change7d !== null && input.change30d !== null && input.change7d > 0 && input.change30d > 0
      ? clamp(Math.min(input.change7d, input.change30d) / 20, 0, 1)
      : input.change7d !== null && input.change7d > 0
        ? 0.35
        : 0.15;
  const trendScore = trendConsistency * 15;

  const narrativeScore = (NARRATIVE_BONUS_CATEGORIES.has(input.category) ? 1 : 0.3) * 10;

  const breakdown: ScoreBreakdownItem[] = [
    { label: "7d momentum", points: round1(momentum7d), max: 30 },
    { label: "30d momentum", points: round1(momentum30d), max: 20 },
    { label: "Relatief volume (vol/mcap)", points: round1(relVolumeScore), max: 15 },
    { label: "Liquiditeit / Binance-listing", points: round1(liquidityScore), max: 10 },
    { label: "Trendkwaliteit", points: round1(trendScore), max: 15 },
    { label: "Narrative/categorie-bonus", points: round1(narrativeScore), max: 10 },
  ];

  let raw = breakdown.reduce((sum, b) => sum + b.points, 0);
  const penalties: ScoreBreakdownItem[] = [];

  // Straf: alleen 24u omhoog, 7d/30d zwak
  if (
    input.change24h !== null &&
    input.change24h > 8 &&
    (input.change7d ?? 0) < 3 &&
    (input.change30d ?? 0) < 3
  ) {
    penalties.push({ label: "Alleen 24u-pump, 7d/30d zwak", points: -15, max: 0 });
    raw -= 15;
  }

  // Straf: extreme candle zonder volume-followthrough
  if (input.change24h !== null && input.change24h > 20 && relVolume < 0.08) {
    penalties.push({ label: "Extreme 24u-candle zonder volume-followthrough", points: -10, max: 0 });
    raw -= 10;
  }

  // Straf: onbekende unlock/dilutie-risico bij tiny cap
  if (input.marketCap > 0 && input.marketCap < 150_000_000) {
    penalties.push({ label: "Tiny cap: unlock/dilutie-risico onbekend", points: -10, max: 0 });
    raw -= 10;
  }

  const score = clamp(round1(raw), 0, 100);

  return { score, breakdown, penalties };
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export type RiskLevel = "laag" | "midden" | "hoog";

export function computeRisk(input: {
  marketCap: number;
  volume24h: number;
  isBinanceListed: boolean;
}): RiskLevel {
  if (input.marketCap >= 5_000_000_000 && input.isBinanceListed && input.volume24h >= 50_000_000) {
    return "laag";
  }
  if (input.marketCap >= 500_000_000 && input.volume24h >= 15_000_000) {
    return "midden";
  }
  return "hoog";
}
