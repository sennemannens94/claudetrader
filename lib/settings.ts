import { db } from "./db";

export type RiskAppetite = "conservatief" | "normaal" | "agressief";

export interface Settings {
  telegram_bot_token: string;
  telegram_chat_id: string;
  ntfy_topic: string;
  scan_interval_minutes: number;
  daytrade_interval_seconds: number;
  min_market_cap: number;
  max_market_cap_small: number;
  min_24h_volume: number;
  exclude_stables: boolean;
  include_btc: boolean;
  risk_appetite: RiskAppetite;
  daytrade_enabled: boolean;
  only_binance_listed: boolean;
}

interface SettingsRow {
  telegram_bot_token: string;
  telegram_chat_id: string;
  ntfy_topic: string;
  scan_interval_minutes: number;
  daytrade_interval_seconds: number;
  min_market_cap: number;
  max_market_cap_small: number;
  min_24h_volume: number;
  exclude_stables: number;
  include_btc: number;
  risk_appetite: string;
  daytrade_enabled: number;
  only_binance_listed: number;
}

export function getSettings(): Settings {
  const row = db
    .prepare(
      `SELECT telegram_bot_token, telegram_chat_id, ntfy_topic, scan_interval_minutes,
              daytrade_interval_seconds, min_market_cap, max_market_cap_small, min_24h_volume,
              exclude_stables, include_btc, risk_appetite, daytrade_enabled, only_binance_listed
       FROM settings WHERE id = 1`
    )
    .get() as SettingsRow | undefined;

  if (!row) {
    return {
      telegram_bot_token: process.env.TELEGRAM_BOT_TOKEN || "",
      telegram_chat_id: process.env.TELEGRAM_CHAT_ID || "",
      ntfy_topic: process.env.NTFY_TOPIC || "",
      scan_interval_minutes: Number(process.env.SCAN_INTERVAL_MINUTES) || 5,
      daytrade_interval_seconds: Number(process.env.DAYTRADE_INTERVAL_SECONDS) || 60,
      min_market_cap: 500_000_000,
      max_market_cap_small: 1_500_000_000,
      min_24h_volume: 15_000_000,
      exclude_stables: true,
      include_btc: true,
      risk_appetite: "normaal",
      daytrade_enabled: true,
      only_binance_listed: false,
    };
  }

  return {
    telegram_bot_token: row.telegram_bot_token || process.env.TELEGRAM_BOT_TOKEN || "",
    telegram_chat_id: row.telegram_chat_id || process.env.TELEGRAM_CHAT_ID || "",
    ntfy_topic: row.ntfy_topic || process.env.NTFY_TOPIC || "",
    scan_interval_minutes: row.scan_interval_minutes,
    daytrade_interval_seconds: row.daytrade_interval_seconds,
    min_market_cap: row.min_market_cap,
    max_market_cap_small: row.max_market_cap_small,
    min_24h_volume: row.min_24h_volume,
    exclude_stables: !!row.exclude_stables,
    include_btc: !!row.include_btc,
    risk_appetite: row.risk_appetite as RiskAppetite,
    daytrade_enabled: !!row.daytrade_enabled,
    only_binance_listed: !!row.only_binance_listed,
  };
}

export function updateSettings(partial: Partial<Settings>): Settings {
  const current = getSettings();
  const next: Settings = { ...current, ...partial };

  db.prepare(
    `UPDATE settings SET
      telegram_bot_token = @telegram_bot_token,
      telegram_chat_id = @telegram_chat_id,
      ntfy_topic = @ntfy_topic,
      scan_interval_minutes = @scan_interval_minutes,
      daytrade_interval_seconds = @daytrade_interval_seconds,
      min_market_cap = @min_market_cap,
      max_market_cap_small = @max_market_cap_small,
      min_24h_volume = @min_24h_volume,
      exclude_stables = @exclude_stables,
      include_btc = @include_btc,
      risk_appetite = @risk_appetite,
      daytrade_enabled = @daytrade_enabled,
      only_binance_listed = @only_binance_listed
     WHERE id = 1`
  ).run({
    ...next,
    exclude_stables: next.exclude_stables ? 1 : 0,
    include_btc: next.include_btc ? 1 : 0,
    daytrade_enabled: next.daytrade_enabled ? 1 : 0,
    only_binance_listed: next.only_binance_listed ? 1 : 0,
  });

  return next;
}
