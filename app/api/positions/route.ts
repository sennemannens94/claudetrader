import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { getSpotPrice } from "@/lib/binance";

interface PositionRow {
  id: string;
  pair: string;
  kind: string;
  setup_id: string | null;
  entry: number;
  stop_loss: number;
  take_profit_1: number;
  take_profit_2: number;
  invalidation_price: number | null;
  status: string;
  tp1_hit: number;
  taken_at: string;
  closed_at: string | null;
}

export async function GET() {
  const rows = db
    .prepare(`SELECT * FROM active_position ORDER BY taken_at DESC LIMIT 100`)
    .all() as PositionRow[];

  const withPnl = await Promise.all(
    rows.map(async (row) => {
      const price = row.status === "actief" || row.status === "target 1" ? await getSpotPrice(row.pair) : null;
      const pnlPct = price !== null ? ((price - row.entry) / row.entry) * 100 : null;
      return {
        id: row.id,
        pair: row.pair,
        kind: row.kind,
        setupId: row.setup_id,
        entry: row.entry,
        stopLoss: row.stop_loss,
        takeProfit1: row.take_profit_1,
        takeProfit2: row.take_profit_2,
        invalidationPrice: row.invalidation_price,
        status: row.status,
        tp1Hit: !!row.tp1_hit,
        takenAt: row.taken_at,
        closedAt: row.closed_at,
        currentPrice: price,
        pnlPct,
      };
    })
  );

  return NextResponse.json({ items: withPnl });
}
