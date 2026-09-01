import { db } from "./db";

// Zelfde drempels als het "als ik alleen score >= X nam"-rapport op de Paper Lab-pagina, zodat
// het trackrecord-cijfer op een aanbeveling/setup exact overeenkomt met wat die pagina toont.
export const SCORE_THRESHOLDS = [0, 50, 60, 70, 80, 90];
export const MIN_SAMPLE_SIZE = 8;

export interface HistoricalConfidence {
  sampleSize: number;
  winRatePct: number | null;
  avgR: number | null;
  sufficientData: boolean;
}

function scoreBucket(score: number): number {
  let bucket = SCORE_THRESHOLDS[0];
  for (const t of SCORE_THRESHOLDS) {
    if (score >= t) bucket = t;
  }
  return bucket;
}

/**
 * Hoe presteerden vergelijkbare signalen tot nu toe écht (op basis van gesloten paper-trades)?
 * Swing wordt gebundeld op categorie (AI/DeFi/L1/...), daytrade op score-drempel — dezelfde
 * bundeling als het Rapport-tabblad in Paper Lab, zodat de cijfers overal kloppen met elkaar.
 * Bij te weinig data (< MIN_SAMPLE_SIZE) wordt sufficientData: false, zodat de UI/het
 * Telegram-bericht nooit een winrate op een handjevol trades als betrouwbaar voorstelt.
 */
export function getHistoricalConfidence(params: {
  source: "swing" | "daytrade";
  category?: string | null;
  score: number;
}): HistoricalConfidence {
  let rows: { pnl_usd: number; r_multiple: number | null }[];

  if (params.source === "swing") {
    rows = db
      .prepare(
        `SELECT pnl_usd, r_multiple FROM paper_trade
         WHERE source = 'swing' AND category = ? AND status LIKE 'closed_%' AND pnl_usd IS NOT NULL`
      )
      .all(params.category ?? "overig") as { pnl_usd: number; r_multiple: number | null }[];
  } else {
    const bucket = scoreBucket(params.score);
    rows = db
      .prepare(
        `SELECT pnl_usd, r_multiple FROM paper_trade
         WHERE source = 'daytrade' AND score >= ? AND status LIKE 'closed_%' AND pnl_usd IS NOT NULL`
      )
      .all(bucket) as { pnl_usd: number; r_multiple: number | null }[];
  }

  const sampleSize = rows.length;
  const wins = rows.filter((r) => r.pnl_usd >= 0).length;
  const rValues = rows.map((r) => r.r_multiple).filter((r): r is number => r !== null);

  return {
    sampleSize,
    winRatePct: sampleSize > 0 ? (wins / sampleSize) * 100 : null,
    avgR: rValues.length > 0 ? rValues.reduce((s, r) => s + r, 0) / rValues.length : null,
    sufficientData: sampleSize >= MIN_SAMPLE_SIZE,
  };
}
