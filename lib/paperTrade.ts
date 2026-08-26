import { db, newId } from "./db";
import { getSettings, type Settings } from "./settings";
import { getSpotPrice, getKlines, toUsdtPair, type Kline } from "./binance";
import { sendAlert, sendPaperTradeNotification, type AlertPayload, type AlertType, type SendAlertResult } from "./notify";
import { logError } from "./logger";

const APP_URL = process.env.APP_URL || "http://localhost:3000";

const OPEN_TYPES: AlertType[] = ["SWING_PICK", "DAYTRADE_SETUP"];
const EXIT_TYPE_KIND: Partial<Record<AlertType, "tp1" | "tp2" | "sl" | "thesis">> = {
  SELL_TP1: "tp1",
  SELL_TP2: "tp2",
  SELL_STOP: "sl",
  THESIS_BROKEN: "thesis",
};

export interface PaperTradeRow {
  id: string;
  alert_id: string | null;
  source: string;
  pair: string;
  side: string;
  status: string;
  entry_price: number | null;
  stop_loss: number | null;
  take_profit_1: number | null;
  take_profit_2: number | null;
  size_quote_usd: number;
  fees_bps: number;
  slippage_bps: number;
  fill_type: string | null;
  remaining_fraction: number;
  breakeven_active: number;
  opened_at: string | null;
  closed_at: string | null;
  close_price: number | null;
  close_reason: string | null;
  r_multiple: number | null;
  pnl_usd: number | null;
  pnl_pct: number | null;
  realized_pnl_usd: number;
  mfe_pct: number | null;
  mae_pct: number | null;
  notes: string | null;
  binance_url: string | null;
  category: string | null;
  score: number | null;
  taken_live: number;
  skip_reason: string | null;
  last_checked_at: string | null;
  created_at: string;
  updated_at: string;
}

function fmt(n: number): string {
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toFixed(8);
}

/** Slippage maakt een long-entry duurder en een long-exit goedkoper (lagere opbrengst) — altijd in het nadeel van de simulatie, zoals in echte handel. */
function computeFillPrice(rawPrice: number, slippageBps: number, direction: "entry" | "exit"): number {
  const factor = direction === "entry" ? 1 + slippageBps / 10000 : 1 - slippageBps / 10000;
  return rawPrice * factor;
}

function feeUsd(notionalUsd: number, feesBps: number): number {
  return notionalUsd * (feesBps / 10000);
}

/** Vertaalt het refSymbol van een alert naar een Binance-pair. Swing-alerts dragen een kaal
 * coinsymbool (bv. "ENA"), daytrade/exit-alerts dragen al een pair (bv. "TRXUSDT"). */
function normalizePair(type: AlertType, refSymbol: string): string {
  return type === "SWING_PICK" ? toUsdtPair(refSymbol) : refSymbol;
}

function describeSkipReason(reason: string): string {
  const map: Record<string, string> = {
    duplicate_open: "al een open paper-trade voor deze pair",
    capacity: "maximum aantal open paper-trades bereikt",
    daily_max: "dagelijks maximum nieuwe paper-trades bereikt",
    missing_sl_tp: "geen stop-loss/take-profit beschikbaar in de alert",
  };
  return map[reason] ?? reason;
}

function describeCloseReason(reason: string): string {
  const map: Record<string, string> = {
    tp2: "TP2 geraakt",
    tp1_only: "TP1 geraakt, rest op break-even",
    stop: "stop-loss geraakt",
    be_stop: "break-even stop na TP1 geraakt",
    thesis_broken: "thesis kapot / invalidatie",
    expired: "verlopen (auto-expire)",
  };
  return map[reason] ?? reason;
}

/**
 * Centrale ingang: stuurt de Telegram/ntfy-alert (met cooldown/dagmaximum) en registreert
 * daarna ALTIJD een paper-trade-actie voor signalen die de gates passeerden. Als de alert
 * geblokkeerd werd door cooldown/dagmaximum is er geen alertId en dus ook geen paper-trade —
 * er ging immers geen signaal de deur uit.
 */
export async function sendAlertAndPaperTrade(payload: AlertPayload): Promise<SendAlertResult> {
  const result = await sendAlert(payload);
  if (!result.alertId) return result;

  try {
    await handleAlertForPaperTrade(result.alertId, payload, true);
  } catch (err) {
    logError(`paperTrade:handleAlert (${payload.type}/${payload.refSymbol})`, err);
  }

  return result;
}

async function handleAlertForPaperTrade(alertId: string, payload: AlertPayload, notify: boolean): Promise<void> {
  if (OPEN_TYPES.includes(payload.type)) {
    await openPaperTrade(alertId, payload, notify);
    return;
  }
  const kind = EXIT_TYPE_KIND[payload.type];
  if (kind) {
    await closeFromExitAlert(payload, kind, notify);
  }
  // TEST-alerts komen hier nooit: callers sturen die nog altijd via het gewone sendAlert().
}

async function openPaperTrade(alertId: string, payload: AlertPayload, notify: boolean): Promise<void> {
  const settings = getSettings();
  const source = payload.type === "SWING_PICK" ? "swing" : "daytrade";
  const pair = normalizePair(payload.type, payload.refSymbol);
  const now = new Date().toISOString();

  function skip(reason: string) {
    const id = newId("paper");
    db.prepare(
      `INSERT INTO paper_trade
        (id, alert_id, source, pair, side, status, entry_price, stop_loss, take_profit_1, take_profit_2,
         size_quote_usd, fees_bps, slippage_bps, notes, binance_url, category, score, skip_reason,
         created_at, updated_at)
       VALUES
        (@id, @alertId, @source, @pair, 'long', 'skipped', @entryPrice, @stopLoss, @tp1, @tp2,
         @sizeUsd, @feesBps, @slippageBps, @notes, @binanceUrl, @category, @score, @reason,
         @now, @now)`
    ).run({
      id,
      alertId,
      source,
      pair,
      entryPrice: payload.price,
      stopLoss: payload.stopLoss ?? null,
      tp1: payload.takeProfit1 ?? null,
      tp2: payload.takeProfit2 ?? null,
      sizeUsd: settings.paper_default_size_usd,
      feesBps: settings.paper_fees_bps,
      slippageBps: settings.paper_slippage_bps,
      notes: payload.reasonShort,
      binanceUrl: payload.binanceUrl,
      category: payload.category ?? null,
      score: payload.score ?? null,
      reason,
      now,
    });
  }

  // 1. geen dubbele open positie op dezelfde pair+source
  const existingOpen = db
    .prepare(`SELECT id FROM paper_trade WHERE pair = ? AND source = ? AND status IN ('open','tp1_hit')`)
    .get(pair, source);
  if (existingOpen) return skip("duplicate_open");

  // 2. capaciteit
  const openCount = (db.prepare(`SELECT COUNT(*) AS c FROM paper_trade WHERE status IN ('open','tp1_hit')`).get() as {
    c: number;
  }).c;
  if (openCount >= settings.paper_max_open_trades) return skip("capacity");

  // 3. dagmaximum nieuwe paper-trades
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const dailyCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM paper_trade WHERE created_at >= ? AND status != 'skipped'`).get(since) as {
      c: number;
    }
  ).c;
  if (dailyCount >= settings.paper_max_per_day) return skip("daily_max");

  // 4. SL/TP moet aanwezig zijn — geen nep-niveaus verzinnen
  if (payload.stopLoss === undefined || payload.takeProfit1 === undefined || payload.takeProfit2 === undefined) {
    return skip("missing_sl_tp");
  }

  // 5. fill bepalen
  const rawFill = settings.paper_use_next_candle_close ? (await getSpotPrice(pair)) ?? payload.price : payload.price;
  const entryPrice = computeFillPrice(rawFill, settings.paper_slippage_bps, "entry");
  const entryFee = feeUsd(settings.paper_default_size_usd, settings.paper_fees_bps);

  const id = newId("paper");
  db.prepare(
    `INSERT INTO paper_trade
      (id, alert_id, source, pair, side, status, entry_price, stop_loss, take_profit_1, take_profit_2,
       size_quote_usd, fees_bps, slippage_bps, fill_type, remaining_fraction, opened_at,
       realized_pnl_usd, notes, binance_url, category, score, created_at, updated_at)
     VALUES
      (@id, @alertId, @source, @pair, 'long', 'open', @entryPrice, @stopLoss, @tp1, @tp2,
       @sizeUsd, @feesBps, @slippageBps, @fillType, 1, @now,
       @realizedPnl, @notes, @binanceUrl, @category, @score, @now, @now)`
  ).run({
    id,
    alertId,
    source,
    pair,
    entryPrice,
    stopLoss: payload.stopLoss,
    tp1: payload.takeProfit1,
    tp2: payload.takeProfit2,
    sizeUsd: settings.paper_default_size_usd,
    feesBps: settings.paper_fees_bps,
    slippageBps: settings.paper_slippage_bps,
    fillType: settings.paper_use_next_candle_close ? "live_price_bij_fill" : "signaalprijs",
    realizedPnl: -entryFee,
    notes: payload.reasonShort,
    binanceUrl: payload.binanceUrl,
    category: payload.category ?? null,
    score: payload.score ?? null,
    now,
  });

  db.prepare(
    `INSERT INTO paper_fill (id, paper_trade_id, timestamp, price, reason, fraction, pnl_usd) VALUES (?,?,?,?,?,?,?)`
  ).run(newId("fill"), id, now, entryPrice, "open", 1, -entryFee);

  if (notify) {
    await sendPaperTradeNotification(
      `Paper trade geopend: ${pair}`,
      [
        "Paper trade geopend:",
        `${pair} long`,
        `Entry ${fmt(entryPrice)}`,
        `SL ${fmt(payload.stopLoss)}`,
        `TP1 ${fmt(payload.takeProfit1)}`,
        `TP2 ${fmt(payload.takeProfit2)}`,
        `Paper size $${settings.paper_default_size_usd}`,
        `Volg resultaat in Paper Lab: ${APP_URL}/paper`,
      ].join("\n"),
      payload.binanceUrl
    );
  }
}

async function closeFromExitAlert(payload: AlertPayload, kind: "tp1" | "tp2" | "sl" | "thesis", notify: boolean): Promise<void> {
  const pair = payload.refSymbol;
  const trade = db
    .prepare(`SELECT * FROM paper_trade WHERE pair = ? AND source = 'daytrade' AND status IN ('open','tp1_hit') LIMIT 1`)
    .get(pair) as PaperTradeRow | undefined;
  if (!trade) return; // geen bijbehorende (niet-overgeslagen) paper-trade voor deze pair

  if (kind === "tp1") {
    if (trade.status === "open") applyPartialTp1(trade, payload.price, notify);
    return;
  }
  if (kind === "tp2") return finalizeClose(trade, payload.price, "closed_tp", "tp2", notify);
  if (kind === "sl") return finalizeClose(trade, payload.price, "closed_sl", trade.status === "tp1_hit" ? "be_stop" : "stop", notify);
  if (kind === "thesis") return finalizeClose(trade, payload.price, "closed_invalidated", "thesis_broken", notify);
}

function applyPartialTp1(trade: PaperTradeRow, rawPrice: number, notify: boolean): void {
  const fillPrice = computeFillPrice(rawPrice, trade.slippage_bps, "exit");
  const portionUsd = trade.size_quote_usd * 0.5;
  const grossPnl = (portionUsd * (fillPrice - trade.entry_price!)) / trade.entry_price!;
  const exitFee = feeUsd(portionUsd, trade.fees_bps);
  const netPnlThisEvent = grossPnl - exitFee;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE paper_trade SET status = 'tp1_hit', remaining_fraction = 0.5, breakeven_active = 1,
      realized_pnl_usd = realized_pnl_usd + @net, updated_at = @now WHERE id = @id`
  ).run({ net: netPnlThisEvent, now, id: trade.id });

  db.prepare(
    `INSERT INTO paper_fill (id, paper_trade_id, timestamp, price, reason, fraction, pnl_usd) VALUES (?,?,?,?,?,?,?)`
  ).run(newId("fill"), trade.id, now, fillPrice, "tp1", 0.5, netPnlThisEvent);

  if (notify) {
    void sendPaperTradeNotification(
      `Paper TP1: ${trade.pair}`,
      [
        `Paper trade TP1: ${trade.pair}`,
        `50% gesloten op ${fmt(fillPrice)}, rest naar break-even (${fmt(trade.entry_price!)}).`,
        `Bekijk in Paper Lab: ${APP_URL}/paper`,
      ].join("\n"),
      trade.binance_url ?? ""
    );
  }
}

function finalizeClose(trade: PaperTradeRow, rawPrice: number, status: string, reason: string, notify: boolean): void {
  const fillPrice = computeFillPrice(rawPrice, trade.slippage_bps, "exit");
  const portionUsd = trade.size_quote_usd * trade.remaining_fraction;
  const grossPnl = (portionUsd * (fillPrice - trade.entry_price!)) / trade.entry_price!;
  const exitFee = feeUsd(portionUsd, trade.fees_bps);
  const netPnlThisEvent = grossPnl - exitFee;
  const totalPnl = trade.realized_pnl_usd + netPnlThisEvent;
  const riskUsd = (trade.size_quote_usd * (trade.entry_price! - trade.stop_loss!)) / trade.entry_price!;
  const rMultiple = riskUsd > 0 ? totalPnl / riskUsd : 0;
  const now = new Date().toISOString();

  db.prepare(
    `UPDATE paper_trade SET status = @status, remaining_fraction = 0, closed_at = @now, close_price = @fillPrice,
      close_reason = @reason, pnl_usd = @totalPnl, pnl_pct = @pnlPct, r_multiple = @rMultiple,
      realized_pnl_usd = @totalPnl, updated_at = @now WHERE id = @id`
  ).run({
    status,
    now,
    fillPrice,
    reason,
    totalPnl,
    pnlPct: (totalPnl / trade.size_quote_usd) * 100,
    rMultiple,
    id: trade.id,
  });

  db.prepare(
    `INSERT INTO paper_fill (id, paper_trade_id, timestamp, price, reason, fraction, pnl_usd) VALUES (?,?,?,?,?,?,?)`
  ).run(newId("fill"), trade.id, now, fillPrice, reason, trade.remaining_fraction, netPnlThisEvent);

  if (notify) {
    const win = totalPnl >= 0;
    void sendPaperTradeNotification(
      `Paper trade gesloten: ${trade.pair}`,
      [
        `Paper trade gesloten: ${win ? "WIN" : "LOSS"} ${rMultiple >= 0 ? "+" : ""}${rMultiple.toFixed(2)}R / ${totalPnl >= 0 ? "+" : ""}$${totalPnl.toFixed(2)}`,
        `Reden: ${describeCloseReason(reason)}`,
        `Bekijk in Paper Lab: ${APP_URL}/paper`,
      ].join("\n"),
      trade.binance_url ?? ""
    );
  }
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

async function processOpenTrade(trade: PaperTradeRow, settings: Settings): Promise<boolean> {
  const openedAtMs = new Date(trade.opened_at ?? trade.created_at).getTime();
  const ageMs = Date.now() - openedAtMs;
  const expireMs =
    trade.source === "daytrade"
      ? settings.paper_auto_expire_hours_daytrade * 60 * 60 * 1000
      : settings.paper_auto_expire_days_swing * 24 * 60 * 60 * 1000;

  if (ageMs > expireMs) {
    const price = (await getSpotPrice(trade.pair)) ?? trade.entry_price!;
    finalizeClose(trade, price, "closed_expired", "expired", true);
    return true;
  }

  const timeframe = trade.source === "daytrade" ? "15m" : "4h";
  let klines: Kline[];
  try {
    klines = await getKlines(trade.pair, timeframe, 30);
  } catch {
    return false; // tijdelijke netwerk/rate-limit fout: probeer volgende tick opnieuw
  }
  if (klines.length === 0) return false;

  const sinceMs = trade.last_checked_at ? new Date(trade.last_checked_at).getTime() : openedAtMs;
  const relevant = klines.filter((k) => k.closeTime > sinceMs);
  const candlesToScan = relevant.length > 0 ? relevant : klines.slice(-1);

  let mfe = trade.mfe_pct ?? 0;
  let mae = trade.mae_pct ?? 0;
  for (const k of candlesToScan) {
    const favorable = ((k.high - trade.entry_price!) / trade.entry_price!) * 100;
    const adverse = ((k.low - trade.entry_price!) / trade.entry_price!) * 100;
    if (favorable > mfe) mfe = favorable;
    if (adverse < mae) mae = adverse;
  }

  const effectiveSl = trade.breakeven_active ? trade.entry_price! : trade.stop_loss!;
  const targetPrice = trade.status === "tp1_hit" ? trade.take_profit_2! : trade.take_profit_1!;

  let outcome: "sl" | "tp" | null = null;
  for (const k of candlesToScan) {
    const hit = resolveCandleHit({ high: k.high, low: k.low }, { stopLoss: effectiveSl, targetPrice });
    if (hit) {
      outcome = hit;
      break;
    }
  }

  const now = new Date().toISOString();
  db.prepare(`UPDATE paper_trade SET mfe_pct = @mfe, mae_pct = @mae, last_checked_at = @now, updated_at = @now WHERE id = @id`).run(
    { mfe, mae, now, id: trade.id }
  );

  if (!outcome) return false;

  if (outcome === "sl") {
    finalizeClose(trade, effectiveSl, "closed_sl", trade.status === "tp1_hit" ? "be_stop" : "stop", true);
    return true;
  }
  if (trade.status === "open") {
    applyPartialTp1(trade, targetPrice, true);
    return true;
  }
  finalizeClose(trade, targetPrice, "closed_tp", "tp2", true);
  return true;
}

/**
 * Onafhankelijke periodieke check van ALLE open paper-trades (ook die zonder een bijbehorende
 * live positie) tegen recente candle-highs/lows. Dit is de primaire manier waarop swing-
 * paper-trades sluiten, aangezien daar geen live exit-scan voor bestaat.
 */
export async function runPaperEngineTick(): Promise<{ checked: number; actions: number }> {
  const settings = getSettings();
  const openTrades = db.prepare(`SELECT * FROM paper_trade WHERE status IN ('open','tp1_hit')`).all() as PaperTradeRow[];

  let actions = 0;
  for (const trade of openTrades) {
    try {
      const acted = await processOpenTrade(trade, settings);
      if (acted) actions++;
    } catch (err) {
      logError(`paperTrade:tick (${trade.pair})`, err);
    }
  }

  return { checked: openTrades.length, actions };
}

interface AlertRow {
  id: string;
  type: AlertType;
  meta: string | null;
}

/** Verwerkt bestaande alerts (uit vóór Paper Lab bestond) alsnog tot paper-trades, zonder Telegram/ntfy te spammen. */
export async function backfillPaperTradesFromAlerts(): Promise<{ processed: number; errors: number }> {
  const alerts = db
    .prepare(`SELECT id, type, meta FROM alert WHERE type != 'TEST' ORDER BY created_at ASC`)
    .all() as AlertRow[];

  let processed = 0;
  let errors = 0;
  for (const row of alerts) {
    const already = db.prepare(`SELECT id FROM paper_trade WHERE alert_id = ?`).get(row.id);
    if (already || !row.meta) continue;
    try {
      const payload = JSON.parse(row.meta) as AlertPayload;
      await handleAlertForPaperTrade(row.id, payload, false);
      processed++;
    } catch (err) {
      logError(`paperTrade:backfill (${row.id})`, err);
      errors++;
    }
  }
  return { processed, errors };
}

export { describeSkipReason, describeCloseReason };
