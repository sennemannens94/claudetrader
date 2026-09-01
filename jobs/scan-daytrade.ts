import { db } from "@/lib/db";
import { getAllTickers24h, getKlines, binanceSpotUrl } from "@/lib/binance";
import { analyzeDaytradeSetup } from "@/lib/daytrade";
import { isStable } from "@/lib/coingecko";
import { getSettings } from "@/lib/settings";
import { sendAlertAndPaperTrade } from "@/lib/paperTrade";
import { getHistoricalConfidence } from "@/lib/paperStats";
import { DEMO_DAYTRADE_SETUPS } from "@/lib/demoData";
import { acquireScanLock, releaseScanLock } from "@/lib/scanLock";

const CANDIDATE_PAIR_LIMIT = 15;
const APP_URL = process.env.APP_URL || "http://localhost:3000";
const LOCK_TTL_MS = 90_000;
// Statussen waarbij de gebruiker actief met deze pair bezig is — nooit overschrijven met een
// "nieuwe" suggestie, anders verdwijnt de rij onder een lopende "markeer als genomen"-actie.
const TRACKED_STATUSES = new Set(["actief", "target 1"]);

function setupId(pair: string): string {
  return `dt_${pair}`;
}

/**
 * Scant de meest liquide Binance USDT-paren op 15m/1h daytrade-setups.
 * Toont/bewaart alleen setups die de kwaliteitsdrempel (score >= 72, R/R >= 1.8) halen.
 * Valt terug op demo-setups (duidelijk gemarkeerd) als Binance niet bereikbaar is.
 *
 * De cron-tick en de on-demand scan vanuit /api/daytrade kunnen elkaar overlappen — in Next.js
 * dev-mode kunnen dat zelfs losse module-instanties zijn, dus een in-memory lock volstaat niet.
 * De lock loopt daarom via de settings-tabel (SQLite serialiseert schrijfacties): als een andere
 * scan al bezig is, wordt er niets ingevoegd en gaan we gewoon uit van de huidige rijen.
 */
export async function runDaytradeScan(): Promise<{ count: number }> {
  if (!acquireScanLock("daytrade", LOCK_TTL_MS)) {
    const existing = db.prepare(`SELECT COUNT(*) AS c FROM daytrade_setup WHERE status = 'nieuw'`).get() as {
      c: number;
    };
    return { count: existing.c };
  }
  try {
    return await runDaytradeScanInner();
  } finally {
    releaseScanLock("daytrade");
  }
}

async function runDaytradeScanInner(): Promise<{ count: number }> {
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

  // Upsert op een deterministisch id per pair (i.p.v. delete-all + random id) zodat een setup-rij
  // stabiel blijft tussen scans: een "markeer als genomen"-klik een paar seconden na het laden van
  // de pagina verwijst dan nog steeds naar een bestaande rij, in plaats van een 404 te geven omdat
  // de vorige scan de rij inmiddels verving.
  const upsert = db.prepare(
    `INSERT INTO daytrade_setup
      (id, pair, base_asset, timeframe, direction, entry_low, entry_high, stop_loss,
       take_profit_1, take_profit_2, rr, score, why, avoid_when, status, source,
       historical_win_rate_pct, historical_sample_size, created_at, updated_at)
     VALUES
      (@id, @pair, @baseAsset, @timeframe, @direction, @entryLow, @entryHigh, @stopLoss,
       @takeProfit1, @takeProfit2, @rr, @score, @why, @avoidWhen, 'nieuw', @source,
       @historicalWinRatePct, @historicalSampleSize, @createdAt, @updatedAt)
     ON CONFLICT(id) DO UPDATE SET
       entry_low = excluded.entry_low, entry_high = excluded.entry_high, stop_loss = excluded.stop_loss,
       take_profit_1 = excluded.take_profit_1, take_profit_2 = excluded.take_profit_2, rr = excluded.rr,
       score = excluded.score, why = excluded.why, avoid_when = excluded.avoid_when,
       status = 'nieuw', source = excluded.source, historical_win_rate_pct = excluded.historical_win_rate_pct,
       historical_sample_size = excluded.historical_sample_size, updated_at = excluded.updated_at`
  );
  const statusOf = db.prepare(`SELECT status FROM daytrade_setup WHERE id = ?`);

  const now = new Date().toISOString();
  let written = 0;
  const freshSetups: {
    pair: string;
    score: number;
    rr: number;
    entryLow: number;
    stopLoss: number;
    takeProfit1: number;
    takeProfit2: number;
    why: string;
    confidence: { sampleSize: number; winRatePct: number | null; sufficientData: boolean };
  }[] = [];
  const checkedPairs: string[] = [];

  for (const ticker of candidates) {
    checkedPairs.push(ticker.symbol);
    const id = setupId(ticker.symbol);
    const existing = statusOf.get(id) as { status: string } | undefined;
    if (existing && TRACKED_STATUSES.has(existing.status)) continue; // gebruiker is hier al actief mee bezig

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

      const confidence = getHistoricalConfidence({ source: "daytrade", score: analysis.score });

      upsert.run({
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
        source: "live",
        historicalWinRatePct: confidence.winRatePct,
        historicalSampleSize: confidence.sampleSize,
        createdAt: now,
        updatedAt: now,
      });
      written++;
      freshSetups.push({
        pair: ticker.symbol,
        score: analysis.score,
        rr: analysis.rr,
        entryLow: analysis.entryLow,
        stopLoss: analysis.stopLoss,
        takeProfit1: analysis.takeProfit1,
        takeProfit2: analysis.takeProfit2,
        why,
        confidence,
      });
    } catch {
      // sla dit paar over bij een tijdelijke fout (rate limit, netwerk) en ga door met de rest
      continue;
    }
  }

  // Ruim 'nieuw'-rijen op voor pairs die dit keer gecheckt zijn maar niet meer kwalificeren, en
  // voor pairs die helemaal uit de top-15 gevallen zijn. Rijen die de gebruiker actief volgt
  // (TRACKED_STATUSES) blijven altijd staan, ongeacht of hun pair nog in de candidate-lijst zit.
  const freshIds = new Set(freshSetups.map((s) => setupId(s.pair)));
  const staleFromChecked = checkedPairs.filter((p) => !freshIds.has(setupId(p)));
  const droppedOut = db
    .prepare(`SELECT pair FROM daytrade_setup WHERE status = 'nieuw'`)
    .all() as { pair: string }[];
  const stalePairs = new Set([
    ...staleFromChecked,
    ...droppedOut.map((r) => r.pair).filter((p) => !candidates.some((c) => c.symbol === p)),
  ]);
  if (stalePairs.size > 0) {
    const del = db.prepare(`DELETE FROM daytrade_setup WHERE id = ? AND status = 'nieuw'`);
    for (const pair of stalePairs) del.run(setupId(pair));
  }

  freshSetups.sort((a, b) => b.score - a.score);
  for (const setup of freshSetups.slice(0, 3)) {
    const baseAsset = setup.pair.replace("USDT", "");
    await sendAlertAndPaperTrade({
      type: "DAYTRADE_SETUP",
      refSymbol: setup.pair,
      title: `Daytrade-setup: ${setup.pair}`,
      reasonShort: `DaytradeScore ${setup.score}/100, R/R ${setup.rr}. ${setup.why}`,
      price: setup.entryLow,
      entry: setup.entryLow,
      stopLoss: setup.stopLoss,
      takeProfit1: setup.takeProfit1,
      takeProfit2: setup.takeProfit2,
      binanceUrl: binanceSpotUrl(baseAsset),
      detailUrl: `${APP_URL}/daytrade`,
      score: setup.score,
      historicalConfidence: {
        sampleSize: setup.confidence.sampleSize,
        winRatePct: setup.confidence.winRatePct,
        sufficientData: setup.confidence.sufficientData,
      },
    });
  }

  return { count: written };
}

function insertDemoSetups(): { count: number } {
  const now = new Date().toISOString();
  const statusOf = db.prepare(`SELECT status FROM daytrade_setup WHERE id = ?`);

  const upsert = db.prepare(
    `INSERT INTO daytrade_setup
      (id, pair, base_asset, timeframe, direction, entry_low, entry_high, stop_loss,
       take_profit_1, take_profit_2, rr, score, why, avoid_when, status, source, created_at, updated_at)
     VALUES
      (@id, @pair, @baseAsset, '15m/1h', 'long', @entryLow, @entryHigh, @stopLoss,
       @takeProfit1, @takeProfit2, @rr, @score, @why, @avoidWhen, 'nieuw', 'demo', @createdAt, @updatedAt)
     ON CONFLICT(id) DO UPDATE SET
       entry_low = excluded.entry_low, entry_high = excluded.entry_high, stop_loss = excluded.stop_loss,
       take_profit_1 = excluded.take_profit_1, take_profit_2 = excluded.take_profit_2, rr = excluded.rr,
       score = excluded.score, why = excluded.why, avoid_when = excluded.avoid_when,
       status = 'nieuw', source = 'demo', updated_at = excluded.updated_at`
  );

  let written = 0;
  for (const setup of DEMO_DAYTRADE_SETUPS) {
    const id = setupId(setup.pair);
    const existing = statusOf.get(id) as { status: string } | undefined;
    if (existing && TRACKED_STATUSES.has(existing.status)) continue;
    upsert.run({ id, ...setup, createdAt: now, updatedAt: now });
    written++;
  }

  return { count: written };
}
