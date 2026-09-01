import { NextResponse } from "next/server";
import { runDaytradeBacktest } from "@/lib/backtest";

/**
 * Handmatige, trage actie (tientallen seconden voor ~8 pairs x 14 dagen) — geen achtergrondjob,
 * geen caching, gewoon een request/response die de daytrade-heuristiek afspeelt tegen historische
 * Binance-klines.
 */
export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { pairs?: string[]; days?: number };
  const result = await runDaytradeBacktest({ pairs: body.pairs, days: body.days });
  return NextResponse.json(result);
}
