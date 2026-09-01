import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runDaytradeScan } from "@/jobs/scan-daytrade";

interface DaytradeRow {
  id: string;
  pair: string;
  base_asset: string;
  timeframe: string;
  direction: string;
  entry_low: number;
  entry_high: number;
  stop_loss: number;
  take_profit_1: number;
  take_profit_2: number;
  rr: number;
  score: number;
  why: string;
  avoid_when: string;
  status: string;
  source: string;
  historical_win_rate_pct: number | null;
  historical_sample_size: number | null;
  created_at: string;
  updated_at: string;
}

function serialize(row: DaytradeRow) {
  return {
    id: row.id,
    pair: row.pair,
    baseAsset: row.base_asset,
    timeframe: row.timeframe,
    direction: row.direction,
    entryLow: row.entry_low,
    entryHigh: row.entry_high,
    stopLoss: row.stop_loss,
    takeProfit1: row.take_profit_1,
    takeProfit2: row.take_profit_2,
    rr: row.rr,
    score: row.score,
    why: row.why,
    avoidWhen: row.avoid_when,
    status: row.status,
    source: row.source,
    historicalWinRatePct: row.historical_win_rate_pct,
    historicalSampleSize: row.historical_sample_size,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function GET() {
  let rows = db.prepare(`SELECT * FROM daytrade_setup ORDER BY score DESC LIMIT 50`).all() as DaytradeRow[];

  if (rows.length === 0) {
    await runDaytradeScan();
    rows = db.prepare(`SELECT * FROM daytrade_setup ORDER BY score DESC LIMIT 50`).all() as DaytradeRow[];
  }

  return NextResponse.json({ items: rows.map(serialize) });
}
