import { db } from "@/lib/db";
import { getSpotPrice, binanceSpotUrl } from "@/lib/binance";
import type { AlertType } from "@/lib/notify";
import { sendAlertAndPaperTrade } from "@/lib/paperTrade";

const APP_URL = process.env.APP_URL || "http://localhost:3000";

interface ActivePositionRow {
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
}

/**
 * Controleert alle actieve posities tegen de huidige prijs en stuurt exit-alerts
 * (TP1 / TP2 / stop / thesis-broken) zodra een niveau geraakt wordt.
 */
export async function runExitScan(): Promise<{ checked: number; triggered: number }> {
  const positions = db
    .prepare(`SELECT * FROM active_position WHERE status = 'actief'`)
    .all() as ActivePositionRow[];

  let triggered = 0;

  for (const pos of positions) {
    const price = await getSpotPrice(pos.pair);
    if (price === null) continue;

    const baseAsset = pos.pair.replace("USDT", "");
    let newStatus: string | null = null;
    let alertType: AlertType | null = null;
    let sellAdvice = "";
    let title = "";

    if (price <= pos.stop_loss) {
      newStatus = "stop geraakt";
      alertType = "SELL_STOP";
      sellAdvice = "Stop-loss geraakt: sluit de positie nu.";
      title = `Stop geraakt: ${pos.pair}`;
    } else if (pos.invalidation_price !== null && price < pos.invalidation_price) {
      newStatus = "thesis kapot";
      alertType = "THESIS_BROKEN";
      sellAdvice = "Thesis ongeldig: prijs zakte onder het invalidatie-niveau, eruit.";
      title = `Thesis kapot: ${pos.pair}`;
    } else if (price >= pos.take_profit_2) {
      newStatus = "target 2";
      alertType = "SELL_TP2";
      sellAdvice = "TP2 geraakt: sluit de resterende positie.";
      title = `TP2 geraakt: ${pos.pair}`;
    } else if (price >= pos.take_profit_1 && !pos.tp1_hit) {
      newStatus = "target 1";
      alertType = "SELL_TP1";
      sellAdvice = "TP1 geraakt: neem gedeeltelijk winst (bijv. 50%) en verleg de stop naar break-even.";
      title = `TP1 geraakt: ${pos.pair}`;
    }

    if (newStatus && alertType) {
      const result = await sendAlertAndPaperTrade({
        type: alertType,
        refSymbol: pos.pair,
        title,
        reasonShort: sellAdvice,
        price,
        entry: pos.entry,
        stopLoss: pos.stop_loss,
        takeProfit1: pos.take_profit_1,
        takeProfit2: pos.take_profit_2,
        sellAdvice,
        binanceUrl: binanceSpotUrl(baseAsset),
        detailUrl: `${APP_URL}/daytrade`,
      });

      // TP1 blijft "actief" (deel van de positie loopt door), overige statussen sluiten de positie
      const finalStatus = alertType === "SELL_TP1" ? "actief" : newStatus;
      db.prepare(
        `UPDATE active_position SET status = @status, tp1_hit = @tp1Hit, closed_at = @closedAt WHERE id = @id`
      ).run({
        status: finalStatus,
        tp1Hit: alertType === "SELL_TP1" ? 1 : pos.tp1_hit,
        closedAt: finalStatus === "actief" ? null : new Date().toISOString(),
        id: pos.id,
      });

      // Zet de bijbehorende daytrade_setup-rij op dezelfde status. Bij een echte sluiting (stop/
      // TP2/thesis-kapot) haalt dit de pair uit TRACKED_STATUSES, zodat de daytrade-scanner er
      // later weer een verse "nieuw"-suggestie voor mag tonen i.p.v. hem voorgoed te blokkeren.
      if (pos.kind === "daytrade" && pos.setup_id) {
        db.prepare(`UPDATE daytrade_setup SET status = @status, updated_at = @now WHERE id = @id`).run({
          status: newStatus,
          now: new Date().toISOString(),
          id: pos.setup_id,
        });
      }

      if (result.sent) triggered++;
    }
  }

  return { checked: positions.length, triggered };
}
