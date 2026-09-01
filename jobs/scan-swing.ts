import { db, newId } from "@/lib/db";
import { buildCoinUniverse } from "@/lib/coinUniverse";
import { computeRisk, computeSwingScore } from "@/lib/scoring";
import { explainRecommendation } from "@/lib/explain";
import { getSettings } from "@/lib/settings";
import { binanceSpotUrl } from "@/lib/binance";
import { sendAlertAndPaperTrade } from "@/lib/paperTrade";
import { getHistoricalConfidence } from "@/lib/paperStats";
import { fetchAllHeadlines, matchHeadlinesToCoin } from "@/lib/news";
import { acquireScanLock, releaseScanLock } from "@/lib/scanLock";

const STRONG_RECOMMENDATION_THRESHOLD = 80;
const APP_URL = process.env.APP_URL || "http://localhost:3000";
const LOCK_TTL_MS = 90_000;

/**
 * Ververst de swing-aanbevelingen: bouwt het coin-universum, scoort elke coin,
 * schrijft de resultaten weg en stuurt SWING_PICK-alerts voor sterke picks.
 *
 * De cron-tick en de on-demand scan vanuit /api/recommendations kunnen elkaar overlappen — in
 * Next.js dev-mode kunnen dat zelfs losse module-instanties zijn. De lock loopt daarom via de
 * settings-tabel i.p.v. een in-memory vlag: als een andere scan al bezig is, wordt het bestaande
 * aantal aanbevelingen teruggegeven i.p.v. dubbel werk (en dubbele alerts) te veroorzaken.
 */
export async function runSwingScan(): Promise<{ count: number; source: string }> {
  if (!acquireScanLock("swing", LOCK_TTL_MS)) {
    const existing = db.prepare(`SELECT COUNT(*) AS c, MAX(source) AS source FROM recommendation`).get() as {
      c: number;
      source: string | null;
    };
    return { count: existing.c, source: existing.source ?? "live" };
  }
  try {
    return await runSwingScanInner();
  } finally {
    releaseScanLock("swing");
  }
}

async function runSwingScanInner(): Promise<{ count: number; source: string }> {
  const settings = getSettings();
  const universe = await buildCoinUniverse(settings);

  const insert = db.prepare(
    `INSERT INTO recommendation
      (id, coin_id, symbol, name, swing_score, risk, confidence, category, universe, why, pluses, minuses,
       horizon, invalidation, invalidation_price, price, market_cap, change_24h, change_7d, change_30d,
       binance_symbol, binance_futures, score_breakdown, source, historical_win_rate_pct, historical_sample_size,
       news_json, created_at)
     VALUES
      (@id, @coinId, @symbol, @name, @swingScore, @risk, @confidence, @category, @universe, @why, @pluses, @minuses,
       @horizon, @invalidation, @invalidationPrice, @price, @marketCap, @change24h, @change7d, @change30d,
       @binanceSymbol, @binanceFutures, @scoreBreakdown, @source, @historicalWinRatePct, @historicalSampleSize,
       @newsJson, @createdAt)`
  );

  const now = new Date().toISOString();
  let written = 0;

  // Eén fetch (met eigen cache, lib/news.ts) i.p.v. per coin een aparte call — matching zelf is
  // puur/in-memory en kan gewoon synchroon binnen de bestaande .map()-callback hieronder.
  const headlines = await fetchAllHeadlines();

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

    const confidence = getHistoricalConfidence({ source: "swing", category: coin.category, score });
    const news = matchHeadlinesToCoin(headlines, coin.name, coin.symbol);

    return { coin, score, breakdown, penalties, risk, explanation, invalidationPrice, confidence, news };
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
        historicalWinRatePct: r.confidence.winRatePct,
        historicalSampleSize: r.confidence.sampleSize,
        newsJson: JSON.stringify(r.news),
        createdAt: now,
      });
      written++;
    }
  })();

  const strongPicks = worthShowing.filter((r) => r.score >= STRONG_RECOMMENDATION_THRESHOLD).slice(0, 5);
  for (const pick of strongPicks) {
    if (!pick.coin.binanceSymbol) continue;
    // Swing-aanbevelingen hebben van zichzelf alleen een invalidatieniveau; voor de paper-engine
    // (en het Telegram-bericht) leiden we daaruit SL/TP1/TP2 af met dezelfde 1.5R/2.5R-conventie
    // als bij daytrade, zodat elk signaal een volwaardige paper-trade kan worden.
    const stopLoss = pick.invalidationPrice;
    const risk = pick.coin.price - stopLoss;
    const takeProfit1 = risk > 0 ? pick.coin.price + risk * 1.5 : undefined;
    const takeProfit2 = risk > 0 ? pick.coin.price + risk * 2.5 : undefined;

    await sendAlertAndPaperTrade({
      type: "SWING_PICK",
      refSymbol: pick.coin.symbol,
      title: `Sterke swing-pick: ${pick.coin.name} (${pick.coin.symbol})`,
      reasonShort: `SwingScore ${pick.score}/100 — ${pick.explanation.pluses[0] ?? "sterke technische/fundamentele combinatie"}.`,
      price: pick.coin.price,
      stopLoss: risk > 0 ? stopLoss : undefined,
      takeProfit1,
      takeProfit2,
      binanceUrl: binanceSpotUrl(pick.coin.symbol),
      detailUrl: `${APP_URL}/aanbevelingen`,
      category: pick.coin.category,
      score: pick.score,
      historicalConfidence: {
        sampleSize: pick.confidence.sampleSize,
        winRatePct: pick.confidence.winRatePct,
        sufficientData: pick.confidence.sufficientData,
      },
      news: pick.news,
    });
  }

  return { count: written, source: universe.source };
}
