import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSpotPrice } from "@/lib/binance";
import { describeCloseReason, describeSkipReason } from "@/lib/paperTrade";
import type { PaperTradeRow } from "@/lib/paperTrade";
import { SCORE_THRESHOLDS } from "@/lib/paperStats";

function serialize(row: PaperTradeRow, currentPrice: number | null) {
  const unrealizedPct =
    currentPrice !== null && row.entry_price
      ? ((currentPrice - row.entry_price) / row.entry_price) * 100
      : null;
  const unrealizedPnlUsd =
    currentPrice !== null && row.entry_price
      ? row.realized_pnl_usd + (row.size_quote_usd * row.remaining_fraction * (currentPrice - row.entry_price)) / row.entry_price
      : null;

  return {
    id: row.id,
    alertId: row.alert_id,
    source: row.source,
    pair: row.pair,
    side: row.side,
    status: row.status,
    entryPrice: row.entry_price,
    stopLoss: row.stop_loss,
    takeProfit1: row.take_profit_1,
    takeProfit2: row.take_profit_2,
    sizeQuoteUsd: row.size_quote_usd,
    feesBps: row.fees_bps,
    slippageBps: row.slippage_bps,
    fillType: row.fill_type,
    remainingFraction: row.remaining_fraction,
    breakevenActive: !!row.breakeven_active,
    openedAt: row.opened_at,
    closedAt: row.closed_at,
    closePrice: row.close_price,
    closeReason: row.close_reason,
    closeReasonLabel: row.close_reason ? describeCloseReason(row.close_reason) : null,
    rMultiple: row.r_multiple,
    pnlUsd: row.pnl_usd,
    pnlPct: row.pnl_pct,
    mfePct: row.mfe_pct,
    maePct: row.mae_pct,
    notes: row.notes,
    binanceUrl: row.binance_url,
    category: row.category,
    score: row.score,
    takenLive: !!row.taken_live,
    skipReason: row.skip_reason,
    skipReasonLabel: row.skip_reason ? describeSkipReason(row.skip_reason) : null,
    currentPrice,
    unrealizedPct,
    unrealizedPnlUsd,
    createdAt: row.created_at,
  };
}

interface Kpis {
  signalsCount: number;
  openCount: number;
  closedCount: number;
  winRatePct: number | null;
  avgR: number | null;
  totalPnlUsd: number;
  bestTradePnlUsd: number | null;
  worstTradePnlUsd: number | null;
  profitFactor: number | null;
  expectancyUsd: number | null;
}

function computeKpis(): Kpis {
  const signalsCount = (db.prepare(`SELECT COUNT(*) AS c FROM paper_trade`).get() as { c: number }).c;
  const openCount = (
    db.prepare(`SELECT COUNT(*) AS c FROM paper_trade WHERE status IN ('open','tp1_hit')`).get() as { c: number }
  ).c;
  const closed = db
    .prepare(`SELECT pnl_usd, r_multiple FROM paper_trade WHERE status LIKE 'closed_%' AND pnl_usd IS NOT NULL`)
    .all() as { pnl_usd: number; r_multiple: number | null }[];

  const closedCount = closed.length;
  const wins = closed.filter((c) => c.pnl_usd >= 0);
  const losses = closed.filter((c) => c.pnl_usd < 0);
  const totalPnlUsd = closed.reduce((s, c) => s + c.pnl_usd, 0);
  const rValues = closed.map((c) => c.r_multiple).filter((r): r is number => r !== null);
  const grossWin = wins.reduce((s, c) => s + c.pnl_usd, 0);
  const grossLoss = Math.abs(losses.reduce((s, c) => s + c.pnl_usd, 0));

  return {
    signalsCount,
    openCount,
    closedCount,
    winRatePct: closedCount > 0 ? (wins.length / closedCount) * 100 : null,
    avgR: rValues.length > 0 ? rValues.reduce((s, r) => s + r, 0) / rValues.length : null,
    totalPnlUsd,
    bestTradePnlUsd: closed.length > 0 ? Math.max(...closed.map((c) => c.pnl_usd)) : null,
    worstTradePnlUsd: closed.length > 0 ? Math.min(...closed.map((c) => c.pnl_usd)) : null,
    profitFactor: grossLoss > 0 ? grossWin / grossLoss : null,
    expectancyUsd: closedCount > 0 ? totalPnlUsd / closedCount : null,
  };
}

function computeReport() {
  const closed = db
    .prepare(
      `SELECT source, category, score, pnl_usd, r_multiple, opened_at, closed_at
       FROM paper_trade WHERE status LIKE 'closed_%' AND pnl_usd IS NOT NULL`
    )
    .all() as { source: string; category: string | null; score: number | null; pnl_usd: number; r_multiple: number | null; opened_at: string; closed_at: string }[];

  // Winrate per week (ISO-achtige weeksleutel op basis van openedAt), swing vs daytrade
  const weekly = new Map<string, { swing: { wins: number; total: number }; daytrade: { wins: number; total: number } }>();
  for (const t of closed) {
    const d = new Date(t.opened_at);
    const weekStart = new Date(d);
    weekStart.setUTCDate(d.getUTCDate() - d.getUTCDay());
    const key = weekStart.toISOString().slice(0, 10);
    if (!weekly.has(key)) weekly.set(key, { swing: { wins: 0, total: 0 }, daytrade: { wins: 0, total: 0 } });
    const bucket = weekly.get(key)!;
    const target = t.source === "swing" ? bucket.swing : bucket.daytrade;
    target.total++;
    if (t.pnl_usd >= 0) target.wins++;
  }
  const perWeek = [...weekly.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([week, v]) => ({
      week,
      swingWinRatePct: v.swing.total > 0 ? (v.swing.wins / v.swing.total) * 100 : null,
      swingCount: v.swing.total,
      daytradeWinRatePct: v.daytrade.total > 0 ? (v.daytrade.wins / v.daytrade.total) * 100 : null,
      daytradeCount: v.daytrade.total,
    }));

  // Prestatie per categorie (alleen swing-trades hebben een echte categorie)
  const categoryMap = new Map<string, { totalPnl: number; wins: number; total: number }>();
  for (const t of closed) {
    const cat = t.category ?? "onbekend";
    if (!categoryMap.has(cat)) categoryMap.set(cat, { totalPnl: 0, wins: 0, total: 0 });
    const bucket = categoryMap.get(cat)!;
    bucket.totalPnl += t.pnl_usd;
    bucket.total++;
    if (t.pnl_usd >= 0) bucket.wins++;
  }
  const perCategory = [...categoryMap.entries()]
    .map(([category, v]) => ({
      category,
      totalPnlUsd: v.totalPnl,
      winRatePct: v.total > 0 ? (v.wins / v.total) * 100 : null,
      count: v.total,
    }))
    .sort((a, b) => b.totalPnlUsd - a.totalPnlUsd);

  // Score-drempel filter: als je alleen trades met score >= X had genomen
  const withScore = closed.filter((t) => t.score !== null) as (typeof closed[number] & { score: number })[];
  const scoreFilter = SCORE_THRESHOLDS.map((threshold) => {
    const subset = withScore.filter((t) => t.score >= threshold);
    const wins = subset.filter((t) => t.pnl_usd >= 0).length;
    return {
      minScore: threshold,
      count: subset.length,
      winRatePct: subset.length > 0 ? (wins / subset.length) * 100 : null,
      totalPnlUsd: subset.reduce((s, t) => s + t.pnl_usd, 0),
    };
  });

  return { perWeek, perCategory, scoreFilter };
}

async function withSkippedMomentum(rows: PaperTradeRow[]) {
  // Voor overgeslagen signalen: hoe presteerde de prijs sindsdien? Beperkt tot de recentste 20
  // om niet bij elk paginabezoek tientallen live prijzen te hoeven ophalen.
  const recent = rows.slice(0, 20);
  const withMomentum = await Promise.all(
    recent.map(async (r) => {
      const price = await getSpotPrice(r.pair);
      const movePct = price !== null && r.entry_price ? ((price - r.entry_price) / r.entry_price) * 100 : null;
      return { id: r.id, pair: r.pair, skipReason: r.skip_reason, movePct, referencePrice: r.entry_price, currentPrice: price };
    })
  );
  return withMomentum;
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const tab = searchParams.get("tab") ?? "open";

  let rows: PaperTradeRow[];
  if (tab === "open") {
    rows = db.prepare(`SELECT * FROM paper_trade WHERE status IN ('open','tp1_hit') ORDER BY opened_at DESC`).all() as PaperTradeRow[];
  } else if (tab === "closed") {
    rows = db.prepare(`SELECT * FROM paper_trade WHERE status LIKE 'closed_%' ORDER BY closed_at DESC LIMIT 200`).all() as PaperTradeRow[];
  } else if (tab === "skipped") {
    rows = db.prepare(`SELECT * FROM paper_trade WHERE status = 'skipped' ORDER BY created_at DESC LIMIT 100`).all() as PaperTradeRow[];
  } else {
    rows = [];
  }

  const items = await Promise.all(
    rows.map(async (r) => {
      const needsPrice = r.status === "open" || r.status === "tp1_hit";
      const price = needsPrice ? await getSpotPrice(r.pair) : null;
      return serialize(r, price);
    })
  );

  const kpis = computeKpis();
  const report = tab === "report" ? computeReport() : undefined;
  const skippedMomentum = tab === "skipped" ? await withSkippedMomentum(rows) : undefined;

  return NextResponse.json({ items, kpis, report, skippedMomentum });
}
