import { runPaperEngineTick } from "@/lib/paperTrade";
import { acquireScanLock, releaseScanLock } from "@/lib/scanLock";

const LOCK_TTL_MS = 90_000;

/** Controleert alle open paper-trades tegen recente candles (SL/TP/expiry) — zie lib/paperTrade.ts. */
export async function runPaperScan(): Promise<{ checked: number; actions: number }> {
  if (!acquireScanLock("paper", LOCK_TTL_MS)) {
    return { checked: 0, actions: 0 };
  }
  try {
    return await runPaperEngineTick();
  } finally {
    releaseScanLock("paper");
  }
}
