import Database from "better-sqlite3";
import path from "node:path";
import fs from "node:fs";

const DB_FILE = process.env.DATABASE_FILE || "data/crypto-radar.db";
const ABS_PATH = path.isAbsolute(DB_FILE) ? DB_FILE : path.join(process.cwd(), DB_FILE);

fs.mkdirSync(path.dirname(ABS_PATH), { recursive: true });

declare global {
  // eslint-disable-next-line no-var
  var __cryptoRadarDb: Database.Database | undefined;
}

function createConnection(): Database.Database {
  const db = new Database(ABS_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  return db;
}

export const db = globalThis.__cryptoRadarDb ?? createConnection();
if (process.env.NODE_ENV !== "production") {
  globalThis.__cryptoRadarDb = db;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS recommendation (
  id TEXT PRIMARY KEY,
  coin_id TEXT NOT NULL,
  symbol TEXT NOT NULL,
  name TEXT NOT NULL,
  swing_score REAL NOT NULL,
  risk TEXT NOT NULL,
  confidence TEXT NOT NULL DEFAULT 'hoog',
  category TEXT,
  universe TEXT NOT NULL,
  why TEXT NOT NULL,
  pluses TEXT NOT NULL,
  minuses TEXT NOT NULL,
  horizon TEXT NOT NULL,
  invalidation TEXT NOT NULL,
  invalidation_price REAL,
  price REAL NOT NULL,
  market_cap REAL,
  change_24h REAL,
  change_7d REAL,
  change_30d REAL,
  binance_symbol TEXT,
  binance_futures BOOLEAN DEFAULT 0,
  score_breakdown TEXT,
  source TEXT NOT NULL DEFAULT 'live',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS daytrade_setup (
  id TEXT PRIMARY KEY,
  pair TEXT NOT NULL,
  base_asset TEXT NOT NULL,
  timeframe TEXT NOT NULL,
  direction TEXT NOT NULL,
  entry_low REAL NOT NULL,
  entry_high REAL NOT NULL,
  stop_loss REAL NOT NULL,
  take_profit_1 REAL NOT NULL,
  take_profit_2 REAL NOT NULL,
  rr REAL NOT NULL,
  score REAL NOT NULL,
  why TEXT NOT NULL,
  avoid_when TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'nieuw',
  source TEXT NOT NULL DEFAULT 'live',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS alert (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  ref_symbol TEXT NOT NULL,
  message TEXT NOT NULL,
  price REAL,
  meta TEXT,
  sent_telegram BOOLEAN DEFAULT 0,
  sent_ntfy BOOLEAN DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS watch_item (
  id TEXT PRIMARY KEY,
  symbol TEXT NOT NULL,
  coingecko_id TEXT,
  name TEXT NOT NULL,
  note TEXT,
  source TEXT NOT NULL DEFAULT 'manual',
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS active_position (
  id TEXT PRIMARY KEY,
  pair TEXT NOT NULL,
  kind TEXT NOT NULL,
  setup_id TEXT,
  entry REAL NOT NULL,
  stop_loss REAL NOT NULL,
  take_profit_1 REAL NOT NULL,
  take_profit_2 REAL NOT NULL,
  invalidation_price REAL,
  status TEXT NOT NULL DEFAULT 'actief',
  tp1_hit BOOLEAN DEFAULT 0,
  taken_at TEXT NOT NULL,
  closed_at TEXT
);

CREATE TABLE IF NOT EXISTS settings (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  telegram_bot_token TEXT DEFAULT '',
  telegram_chat_id TEXT DEFAULT '',
  ntfy_topic TEXT DEFAULT '',
  scan_interval_minutes INTEGER DEFAULT 5,
  daytrade_interval_seconds INTEGER DEFAULT 60,
  min_market_cap REAL DEFAULT 500000000,
  max_market_cap_small REAL DEFAULT 1500000000,
  min_24h_volume REAL DEFAULT 15000000,
  exclude_stables BOOLEAN DEFAULT 1,
  include_btc BOOLEAN DEFAULT 1,
  risk_appetite TEXT DEFAULT 'normaal',
  daytrade_enabled BOOLEAN DEFAULT 1,
  only_binance_listed BOOLEAN DEFAULT 0,
  swing_scan_lock_until TEXT,
  daytrade_scan_lock_until TEXT
);

CREATE INDEX IF NOT EXISTS idx_recommendation_created ON recommendation(created_at);
CREATE INDEX IF NOT EXISTS idx_daytrade_created ON daytrade_setup(created_at);
CREATE INDEX IF NOT EXISTS idx_alert_created ON alert(created_at);
CREATE INDEX IF NOT EXISTS idx_alert_type_ref ON alert(type, ref_symbol);
`;

db.exec(SCHEMA);

// Lichte, idempotente migratie voor kolommen die na de eerste release zijn toegevoegd aan een
// tabel die `CREATE TABLE IF NOT EXISTS` niet meer aanraakt op een bestaand databasebestand.
function ensureColumn(table: string, columnDef: string) {
  const columnName = columnDef.trim().split(/\s+/)[0];
  const existing = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (!existing.some((c) => c.name === columnName)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${columnDef}`);
  }
}
ensureColumn("settings", "swing_scan_lock_until TEXT");
ensureColumn("settings", "daytrade_scan_lock_until TEXT");

db.prepare(
  `INSERT OR IGNORE INTO settings (id) VALUES (1)`
).run();

export type ID = string;

export function newId(prefix: string): ID {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}
