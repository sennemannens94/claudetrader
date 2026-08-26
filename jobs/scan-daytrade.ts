import { db, newId } from "@/lib/db";
import { getAllTickers24h, getKlines, binanceSpotUrl } from "@/lib/binance";
import { analyzeDaytradeSetup } from "@/lib/daytrade";
import { isStable } from "@/lib/coingecko";
import { getSettings } from "@/lib/settings";
import { sendAlert } from "@/lib/notify";
import { DEMO_DAYTRADE_SETUPS } from "@/lib/demoData";

const CANDIDATE_PAIR_LIMIT = 15;
const APP_URL = process.env.APP_URL || "http://localhost:3000";

/**
 * Scant de meest liquide Binance USDT-paren op 15m/1h daytrade-setups.
 * Toont/bewaart alleen setups die de kwaliteitsdrempel (score >= 72, R/R >= 1.8) halen.
 * Valt terug op demo-setups (duidelijk gemarkeerd) als Binance niet bereikbaar is.
 */
export async function runDaytradeScan(): Promise<{ count: number }> {
  const settings = getSettings();
  if (!settings.daytrade_enabled) return { count: 0 };

  let tickers;
  try {
    tickers = await getAllTickers24h();
  } catch {
    return insertDemoSetups();
  }

  const candidates = tickers
    .filter((t) => t.symbol.endsWith("USDT"))
    .filter((t) => !isStable(t.symbol.replace("USDT", "")))
    .sort((a, b) => parseFloat(b.quoteVolume) - parseFloat(a.quoteVolume))
    .slice(0, CANDIDATE_PAIR_LIMIT);

  const insert = db.prepare(
    `INSERT INTO daytrade_setup
      (id, pair, base_asset, timeframe, direction, entry_low, entry_high, stop_loss,
       take_profit_1, take_profit_2, rr, score, why, avoid_when, status, source, created_at, updated_at)
     VALUES
      (@id, @pair, @baseAsset, @timeframe, @direction, @entryLow, @entryHigh, @stopLoss,
       @takeProfit1, @takeProfit2, @rr, @score, @why, @avoidWhen, @status, @source, @createdAt, @updatedAt)`
  );

  const now = new Date().toISOString();
  let written = 0;
  const freshSetups: { pair: string; score: number; rr: number; entryLow: number; why: string }[] = [];

  db.prepare(`DELETE FROM daytrade_setup WHERE status = 'nieuw'`).run();

  for (const ticker of candidates) {
    try {
      const [klines15m, klines1h] = await Promise.all([
        getKlines(ticker.symbol, "15m", 60),
        getKlines(ticker.symbol, "1h", 60),
      ]);
      const analysis = analyzeDaytradeSetup(klines15m, klines1h);
      if (!analysis) continue;

      const baseAsset = ticker.symbol.replace("USDT", "");
      const why = analysis.reasons.length > 0
        ? analysis.reasons.join(". ") + "."
        : "Combinatie van volume en structuur haalt de kwaliteitsdrempel.";
      const avoidWhen = [
        "Niet nemen als de prijs al ver boven de entry-zone staat (te laat)",
        "Niet nemen bij dunne orderbook of plotselinge volume-terugval",
        ...analysis.avoidReasons,
      ].join(". ") + ".";

      const id = newId("dt");
      insert.run({
        id,
        pair: ticker.symbol,
        baseAsset,
        timeframe: "15m/1h",
        direction: analysis.direction,
        entryLow: analysis.entryLow,
        entryHigh: analysis.entryHigh,
        stopLoss: analysis.stopLoss,
        takeProfit1: analysis.takeProfit1,
        takeProfit2: analysis.takeProfit2,
        rr: analysis.rr,
        score: analysis.score,
        why,
        avoidWhen,
        status: "nieuw",
        source: "live",
        createdAt: now,
        updatedAt: now,
      });
      written++;
      freshSetups.push({ pair: ticker.symbol, score: analysis.score, rr: analysis.rr, entryLow: analysis.entryLow, why });
    } catch {
      // sla dit paar over bij een tijdelijke fout (rate limit, netwerk) en ga door met de rest
      continue;
    }
  }

  freshSetups.sort((a, b) => b.score - a.score);
  for (const setup of freshSetups.slice(0, 3)) {
    const baseAsset = setup.pair.replace("USDT", "");
    await sendAlert({
      type: "DAYTRADE_SETUP",
      refSymbol: setup.pair,
      title: `Daytrade-setup: ${setup.pair}`,
      reasonShort: `DaytradeScore ${setup.score}/100, R/R ${setup.rr}. ${setup.why}`,
      price: setup.entryLow,
      entry: setup.entryLow,
      binanceUrl: binanceSpotUrl(baseAsset),
      detailUrl: `${APP_URL}/daytrade`,
    });
  }

  return { count: written };
}

function insertDemoSetups(): { count: number } {
  const now = new Date().toISOString();
  db.prepare(`DELETE FROM daytrade_setup WHERE status = 'nieuw'`).run();

  const insert = db.prepare(
    `INSERT INTO daytrade_setup
      (id, pair, base_asset, timeframe, direction, entry_low, entry_high, stop_loss,
       take_profit_1, take_profit_2, rr, score, why, avoid_when, status, source, created_at, updated_at)
     VALUES
      (@id, @pair, @baseAsset, '15m/1h', 'long', @entryLow, @entryHigh, @stopLoss,
       @takeProfit1, @takeProfit2, @rr, @score, @why, @avoidWhen, 'nieuw', 'demo', @createdAt, @updatedAt)`
  );

  for (const setup of DEMO_DAYTRADE_SETUPS) {
    insert.run({ id: newId("dt"), ...setup, createdAt: now, updatedAt: now });
  }

  return { count: DEMO_DAYTRADE_SETUPS.length };
}
