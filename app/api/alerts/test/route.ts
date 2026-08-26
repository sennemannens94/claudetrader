import { NextResponse } from "next/server";
import { sendAlert } from "@/lib/notify";
import { binanceSpotUrl } from "@/lib/binance";

export async function POST(request: Request) {
  const body = (await request.json().catch(() => ({}))) as { symbol?: string; price?: number };
  const symbol = body.symbol?.toUpperCase() || "BTC";

  const result = await sendAlert({
    type: "TEST",
    refSymbol: `TEST-${symbol}-${Date.now()}`,
    title: `Testmelding: ${symbol}`,
    reasonShort: "Dit is een testmelding om te controleren of Telegram/ntfy correct zijn ingesteld.",
    price: body.price ?? 0,
    binanceUrl: binanceSpotUrl(symbol),
    detailUrl: undefined,
  });

  if (!result.sent) {
    return NextResponse.json({ ok: false, reason: result.reason }, { status: 400 });
  }
  return NextResponse.json({ ok: true, warning: result.partialFailure });
}
