import { db } from "./db";

type ScanName = "swing" | "daytrade" | "paper";

function column(name: ScanName): string {
  if (name === "swing") return "swing_scan_lock_until";
  if (name === "daytrade") return "daytrade_scan_lock_until";
  return "paper_scan_lock_until";
}

/**
 * Atomische lock via de settings-tabel (SQLite serialiseert schrijfacties, dus dit werkt ook
 * tussen losse module-instanties, zoals de cron-job en een API-route in Next.js dev-mode elk
 * hun eigen kopie van scan-*.ts kunnen hebben — een in-memory lock zou dat missen).
 * `ttlMs` is een zelfherstellende vervaltijd voor het geval een scan crasht zonder los te laten.
 */
export function acquireScanLock(name: ScanName, ttlMs: number): boolean {
  const col = column(name);
  const now = new Date();
  const until = new Date(now.getTime() + ttlMs).toISOString();
  const result = db
    .prepare(
      `UPDATE settings SET ${col} = @until
       WHERE id = 1 AND (${col} IS NULL OR ${col} < @now)`
    )
    .run({ until, now: now.toISOString() });
  return result.changes > 0;
}

export function releaseScanLock(name: ScanName): void {
  db.prepare(`UPDATE settings SET ${column(name)} = NULL WHERE id = 1`).run();
}
