import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { runSwingScan } from "@/jobs/scan-swing";

interface RecommendationRow {
  id: string;
  coin_id: string;
  symbol: string;
  name: string;
  swing_score: number;
  risk: string;
  confidence: string;
  category: string;
  universe: string;
  why: string;
  pluses: string;
  minuses: string;
  horizon: string;
  invalidation: string;
  invalidation_price: number | null;
  price: number;
  market_cap: number;
  change_24h: number | null;
  change_7d: number | null;
  change_30d: number | null;
  binance_symbol: string | null;
  binance_futures: number;
  score_breakdown: string;
  source: string;
  historical_win_rate_pct: number | null;
  historical_sample_size: number | null;
  news_json: string | null;
  created_at: string;
}

function serialize(row: RecommendationRow) {
  return {
    id: row.id,
    coinId: row.coin_id,
    symbol: row.symbol,
    name: row.name,
    swingScore: row.swing_score,
    risk: row.risk,
    confidence: row.confidence,
    category: row.category,
    universe: row.universe,
    why: row.why,
    pluses: JSON.parse(row.pluses) as string[],
    minuses: JSON.parse(row.minuses) as string[],
    horizon: row.horizon,
    invalidation: row.invalidation,
    invalidationPrice: row.invalidation_price,
    price: row.price,
    marketCap: row.market_cap,
    change24h: row.change_24h,
    change7d: row.change_7d,
    change30d: row.change_30d,
    binanceSymbol: row.binance_symbol,
    binanceFutures: !!row.binance_futures,
    scoreBreakdown: JSON.parse(row.score_breakdown) as { label: string; points: number; max: number }[],
    source: row.source,
    historicalWinRatePct: row.historical_win_rate_pct,
    historicalSampleSize: row.historical_sample_size,
    news: row.news_json
      ? (JSON.parse(row.news_json) as { title: string; url: string; source: string; publishedAt: string }[])
      : [],
    createdAt: row.created_at,
  };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const universe = searchParams.get("universe"); // large | small | all
  const onlyBinance = searchParams.get("onlyBinance") === "true";
  const limit = Number(searchParams.get("limit")) || 100;

  let rows = db
    .prepare(`SELECT * FROM recommendation ORDER BY swing_score DESC LIMIT ?`)
    .all(limit) as RecommendationRow[];

  if (rows.length === 0) {
    // Nog geen scan gedraaid sinds opstart: forceer een eerste run zodat de pagina niet leeg is
    await runSwingScan();
    rows = db.prepare(`SELECT * FROM recommendation ORDER BY swing_score DESC LIMIT ?`).all(limit) as RecommendationRow[];
  }

  let items = rows.map(serialize);
  if (universe && universe !== "all") items = items.filter((r) => r.universe === universe);
  if (onlyBinance) items = items.filter((r) => r.binanceSymbol !== null);

  return NextResponse.json({ items });
}
