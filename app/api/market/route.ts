import { NextResponse } from "next/server";
import { buildCoinUniverse } from "@/lib/coinUniverse";
import { getSettings } from "@/lib/settings";

export async function GET() {
  const settings = getSettings();
  const universe = await buildCoinUniverse(settings);
  const btc = universe.coins.find((c) => c.symbol === "BTC");

  // Simpele marktregime-heuristiek: als BTC-dominantie stijgt en de meeste altcoins onder BTC's
  // 7d-performance blijven, is het "BTC-led"; anders is er een bredere rotatie naar alts.
  const altSample = universe.coins.filter((c) => c.symbol !== "BTC" && c.change7d !== null);
  const avgAlt7d = altSample.length
    ? altSample.reduce((s, c) => s + (c.change7d ?? 0), 0) / altSample.length
    : 0;
  const regime = btc && btc.change7d !== null && avgAlt7d < btc.change7d ? "btc-led" : "rotatie";

  return NextResponse.json({
    global: universe.global,
    btc: btc
      ? { price: btc.price, change24h: btc.change24h, change7d: btc.change7d }
      : null,
    regime,
    source: universe.source,
  });
}
