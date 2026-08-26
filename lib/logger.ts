import fs from "node:fs";
import path from "node:path";

const LOG_DIR = path.join(process.cwd(), "logs");
const LOG_FILE = path.join(LOG_DIR, "errors.log");

/** Schrijft een foutregel naar logs/errors.log (best-effort, faalt nooit hard). */
export function logError(context: string, err: unknown) {
  const message = err instanceof Error ? err.stack || err.message : String(err);
  const line = `[${new Date().toISOString()}] ${context}: ${message}\n`;
  console.error(line.trim());
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    fs.appendFileSync(LOG_FILE, line);
  } catch {
    // logging mag nooit de applicatie laten crashen
  }
}
