import { NextResponse } from "next/server";
import { backfillPaperTradesFromAlerts } from "@/lib/paperTrade";

/** Verwerkt bestaande alerts (van vóór Paper Lab) alsnog tot paper-trades. Stuurt geen Telegram/ntfy. */
export async function POST() {
  const result = await backfillPaperTradesFromAlerts();
  return NextResponse.json(result);
}
