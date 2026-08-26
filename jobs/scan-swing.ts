import { db, newId } from "@/lib/db";
import { buildCoinUniverse } from "@/lib/coinUniverse";
import { computeRisk, computeSwingScore } from "@/lib/scoring";
import { explainRecommendation } from "@/lib/explain";
import { getSettings } from "@/lib/settings";
import { binanceSpotUrl } from "@/lib/binance";
import { sendAlert } from "@/lib/notify";

const STRONG_RECOMMENDATION_THRESHOLD = 80;
const APP_URL = process.env.APP_URL || "http://localhost:3000";

/**
 * Ververst de swing-aanbevelingen: bouwt het coin-universum, scoort elke coin,
 * schrijft de resultaten weg en stuurt SWING_PICK-alerts voor sterke picks.
 */
export async function runSwingScan(): Promise<{ count: number; source: string }> {
  const settings = getSettings();
  const universe = await buildCoinUniverse(settings);

  const insert = db.prepare(
    `INSERT INTO recommendation
      (id, coin_id, symbol, name, swing_score, risk, confidence, category, universe, why, pluses, minuses,
       horizon, invalidation, invalidation_price, price, market_cap, change_24h, change_7d, change_30d,
       binance_symbol, binance_futures, score_breakdown, source, created_at)
     VALUES
      (@id, @coinId, @symbol, @name, @swingScore, @risk, @confidence, @category, @universe, @why, @pluses, @minuses,
       @horizon, @invalidation, @invalidationPrice, @price, @marketCap, @change24h, @change7d, @change30d,
       @binanceSymbol, @binanceFutures, @scoreBreakdown, @source, @createdAt)`
  );

  const now = new Date().toISOString();
  let written = 0;

  const results = universe.coins.map((coin) => {
    if (settings.only_binance_listed && !coin.binanceListed) return null;

    const { score, breakdown, penalties } = computeSwingScore({
      change24h: coin.change24h,
      change7d: coin.change7d,
      change30d: coin.change30d,
      volume24h: coin.volume24h,
      marketCap: coin.marketCap,
      isBinanceListed: coin.binanceListed,
      category: coin.category,
    });

    const risk = computeRisk({
      marketCap: coin.marketCap,
      volume24h: coin.volume24h,
      isBinanceListed: coin.binanceListed,
    });

    const explanation = explainRecommendation({
      name: coin.name,
      symbol: coin.symbol,
      category: coin.category,
      marketCap: coin.marketCap,
      change7d: coin.change7d,
      change30d: coin.change30d,
      volume24h: coin.volume24h,
      isBinanceListed: coin.binanceListed,
      breakdown,
      penalties,
      score,
    });

    const invalidationPrice = coin.change30d !== null && coin.change30d < 0 ? coin.price * 0.88 : coin.price * 0.85;

    return { coin, score, breakdown, penalties, risk, explanation, invalidationPrice };
  });

  const scored = results.filter((r): r is NonNullable<typeof r> => r !== null);
  scored.sort((a, b) => b.score - a.score);

  // Alleen coins met een minimale score bewaren als "aanbeveling" (voorkomt ruis van zwakke picks)
  const worthShowing = scored.filter((r) => r.score >= 40);

  // Elke scan is een volledige verversing: eerst alle oude aanbevelingen weg (ongeacht bron),
  // zodat live en demo-data nooit door elkaar blijven staan.
  const clearOld = db.prepare(`DELETE FROM recommendation`);
  db.transaction(() => {
    clearOld.run();
    for (const r of worthShowing) {
      const id = newId("rec");
      insert.run({
        id,
        coinId: r.coin.id,
        symbol: r.coin.symbol,
        name: r.coin.name,
        swingScore: r.score,
        risk: r.risk,
        confidence: r.coin.confidence,
        category: r.coin.category,
        universe: r.coin.universe,
        why: r.explanation.why,
        pluses: JSON.stringify(r.explanation.pluses),
        minuses: JSON.stringify(r.explanation.minuses),
        horizon: "swing 3-21 dagen",
        invalidation: r.explanation.invalidation,
        invalidationPrice: r.invalidationPrice,
        price: r.coin.price,
        marketCap: r.coin.marketCap,
        change24h: r.coin.change24h,
        change7d: r.coin.change7d,
        change30d: r.coin.change30d,
        binanceSymbol: r.coin.binanceSymbol,
        binanceFutures: r.coin.binanceFutures ? 1 : 0,
        scoreBreakdown: JSON.stringify(r.breakdown),
        source: universe.source,
        createdAt: now,
      });
      written++;
    }
  })();

  const strongPicks = worthShowing.filter((r) => r.score >= STRONG_RECOMMENDATION_THRESHOLD).slice(0, 5);
  for (const pick of strongPicks) {
    if (!pick.coin.binanceSymbol) continue;
    await sendAlert({
      type: "SWING_PICK",
      refSymbol: pick.coin.symbol,
      title: `Sterke swing-pick: ${pick.coin.name} (${pick.coin.symbol})`,
      reasonShort: `SwingScore ${pick.score}/100 — ${pick.explanation.pluses[0] ?? "sterke technische/fundamentele combinatie"}.`,
      price: pick.coin.price,
      binanceUrl: binanceSpotUrl(pick.coin.symbol),
      detailUrl: `${APP_URL}/aanbevelingen`,
    });
  }

  return { count: written, source: universe.source };
}
