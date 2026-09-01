import { beforeEach, describe, expect, it } from "vitest";
import { db, newId } from "../lib/db";
import { getHistoricalConfidence, MIN_SAMPLE_SIZE, SCORE_THRESHOLDS } from "../lib/paperStats";

beforeEach(() => {
  db.prepare(`DELETE FROM paper_fill`).run();
  db.prepare(`DELETE FROM paper_trade`).run();
});

function seedClosedTrade(overrides: {
  source: "swing" | "daytrade";
  category?: string | null;
  score: number;
  win: boolean;
  rMultiple?: number;
}) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT INTO paper_trade
      (id, source, pair, status, size_quote_usd, fees_bps, slippage_bps, category, score,
       pnl_usd, r_multiple, created_at, updated_at)
     VALUES (@id, @source, 'TESTUSDT', 'closed_tp', 1000, 10, 5, @category, @score, @pnl, @rMultiple, @now, @now)`
  ).run({
    id: newId("paper"),
    source: overrides.source,
    category: overrides.category ?? null,
    score: overrides.score,
    pnl: overrides.win ? 50 : -30,
    rMultiple: overrides.rMultiple ?? (overrides.win ? 1.5 : -1),
    now,
  });
}

describe("getHistoricalConfidence: swing (bucketed op categorie)", () => {
  it("berekent winrate/steekproefgrootte over gesloten swing-trades in dezelfde categorie", () => {
    for (let i = 0; i < 5; i++) seedClosedTrade({ source: "swing", category: "AI", score: 85, win: true });
    for (let i = 0; i < 5; i++) seedClosedTrade({ source: "swing", category: "AI", score: 85, win: false });

    const result = getHistoricalConfidence({ source: "swing", category: "AI", score: 85 });
    expect(result.sampleSize).toBe(10);
    expect(result.winRatePct).toBe(50);
    expect(result.sufficientData).toBe(true);
  });

  it("negeert trades uit een andere categorie", () => {
    for (let i = 0; i < 10; i++) seedClosedTrade({ source: "swing", category: "AI", score: 85, win: true });

    const result = getHistoricalConfidence({ source: "swing", category: "DeFi", score: 85 });
    expect(result.sampleSize).toBe(0);
    expect(result.sufficientData).toBe(false);
    expect(result.winRatePct).toBeNull();
  });
});

describe("getHistoricalConfidence: daytrade (bucketed op score-drempel)", () => {
  it("gebruikt dezelfde drempels als het Paper Lab-rapport en bundelt 'score >= drempel'", () => {
    expect(SCORE_THRESHOLDS).toEqual([0, 50, 60, 70, 80, 90]);

    for (let i = 0; i < 6; i++) seedClosedTrade({ source: "daytrade", score: 72, win: true });
    for (let i = 0; i < 6; i++) seedClosedTrade({ source: "daytrade", score: 85, win: true });

    // Een nieuwe setup met score 76 valt in de 70-bucket (grootste drempel <= 76), en moet dus
    // zowel de score-72 als de score-85 trades meetellen (die vallen allebei in "score >= 70").
    const result = getHistoricalConfidence({ source: "daytrade", score: 76 });
    expect(result.sampleSize).toBe(12);
    expect(result.winRatePct).toBe(100);
  });

  it("telt trades in een hogere bucket niet mee voor een lagere-scorende setup", () => {
    for (let i = 0; i < 10; i++) seedClosedTrade({ source: "daytrade", score: 92, win: true });

    // score 55 valt in de 50-bucket; de score-92 trades (>=90-bucket) horen daar wel bij
    // ("score >= 50" omvat ook 92), dus dit is juist een positieve controle op inclusiviteit.
    const inclusive = getHistoricalConfidence({ source: "daytrade", score: 55 });
    expect(inclusive.sampleSize).toBe(10);

    // Maar een setup met score 95 (bucket 90) mag GEEN trades uit een lagere score meetellen.
    for (let i = 0; i < 10; i++) seedClosedTrade({ source: "daytrade", score: 65, win: false });
    const exclusive = getHistoricalConfidence({ source: "daytrade", score: 95 });
    expect(exclusive.sampleSize).toBe(10); // alleen de score-92 trades, niet de score-65 trades
  });
});

describe("getHistoricalConfidence: te weinig data", () => {
  it("blijft sufficientData: false onder MIN_SAMPLE_SIZE, ongeacht hoe scheef de winrate is", () => {
    for (let i = 0; i < MIN_SAMPLE_SIZE - 1; i++) {
      seedClosedTrade({ source: "swing", category: "L1", score: 90, win: true });
    }
    const result = getHistoricalConfidence({ source: "swing", category: "L1", score: 90 });
    expect(result.sampleSize).toBe(MIN_SAMPLE_SIZE - 1);
    expect(result.winRatePct).toBe(100);
    expect(result.sufficientData).toBe(false);
  });

  it("wordt sufficientData: true zodra de steekproef MIN_SAMPLE_SIZE bereikt", () => {
    for (let i = 0; i < MIN_SAMPLE_SIZE; i++) {
      seedClosedTrade({ source: "swing", category: "L1", score: 90, win: true });
    }
    const result = getHistoricalConfidence({ source: "swing", category: "L1", score: 90 });
    expect(result.sufficientData).toBe(true);
  });
});
