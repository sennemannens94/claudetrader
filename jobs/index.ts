import cron from "node-cron";
import { getSettings } from "@/lib/settings";
import { logError } from "@/lib/logger";
import { runSwingScan } from "./scan-swing";
import { runDaytradeScan } from "./scan-daytrade";
import { runExitScan } from "./scan-exits";
import { runPaperScan } from "./scan-paper";

let started = false;

function log(msg: string) {
  console.log(`[jobs] ${new Date().toISOString()} ${msg}`);
}

/**
 * Registreert de achtergrond-cronjobs (swing-scan, daytrade-scan, exit-check).
 * Wordt eenmalig aangeroepen vanuit instrumentation.ts bij het opstarten van de Next.js-server.
 * Kan uitgezet worden via ENABLE_BACKGROUND_JOBS=false in .env.
 */
export function startBackgroundJobs() {
  if (started) return;
  started = true;

  if (process.env.ENABLE_BACKGROUND_JOBS === "false") {
    log("achtergrond-jobs uitgeschakeld via ENABLE_BACKGROUND_JOBS=false");
    return;
  }

  const settings = getSettings();

  // Swing-scan: elke SCAN_INTERVAL_MINUTES minuten
  const swingCron = `*/${Math.max(1, settings.scan_interval_minutes)} * * * *`;
  cron.schedule(swingCron, async () => {
    try {
      const result = await runSwingScan();
      log(`swing-scan klaar: ${result.count} aanbevelingen (${result.source})`);
    } catch (err) {
      logError("swing-scan", err);
    }
  });

  // Daytrade-scan: elke DAYTRADE_INTERVAL_SECONDS seconden (node-cron minimum resolutie is 1s)
  const daytradeSeconds = Math.max(30, settings.daytrade_interval_seconds);
  cron.schedule(`*/${Math.min(59, daytradeSeconds)} * * * * *`, async () => {
    try {
      const current = getSettings();
      if (!current.daytrade_enabled) return;
      const result = await runDaytradeScan();
      log(`daytrade-scan klaar: ${result.count} setups`);
    } catch (err) {
      logError("daytrade-scan", err);
    }
  });

  // Exit-check: elke 30 seconden
  cron.schedule("*/30 * * * * *", async () => {
    try {
      const result = await runExitScan();
      if (result.triggered > 0) log(`exit-check: ${result.triggered} alert(s) getriggerd (${result.checked} posities)`);
    } catch (err) {
      logError("exit-check", err);
    }
  });

  // Paper-engine tick: elke 45 seconden, checkt alle open paper-trades tegen recente candles
  cron.schedule("*/45 * * * * *", async () => {
    try {
      const result = await runPaperScan();
      if (result.actions > 0) log(`paper-scan: ${result.actions} actie(s) op ${result.checked} open paper-trades`);
    } catch (err) {
      logError("paper-scan", err);
    }
  });

  log("achtergrond-jobs gestart (swing, daytrade, exits, paper)");

  // Directe eerste run zodat het dashboard bij opstart al data heeft
  runSwingScan().catch((err) => logError("initiele swing-scan", err));
}
