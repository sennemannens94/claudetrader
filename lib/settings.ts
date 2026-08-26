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
  paper_default_size_usd: number;
  paper_max_open_trades: number;
  paper_max_per_day: number;
  paper_fees_bps: number;
  paper_slippage_bps: number;
  paper_use_next_candle_close: boolean;
  paper_auto_expire_hours_daytrade: number;
  paper_auto_expire_days_swing: number;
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
  paper_default_size_usd: number;
  paper_max_open_trades: number;
  paper_max_per_day: number;
  paper_fees_bps: number;
  paper_slippage_bps: number;
  paper_use_next_candle_close: number;
  paper_auto_expire_hours_daytrade: number;
  paper_auto_expire_days_swing: number;
}

const DEFAULTS: Settings = {
  telegram_bot_token: "",
  telegram_chat_id: "",
  ntfy_topic: "",
  scan_interval_minutes: 5,
  daytrade_interval_seconds: 60,
  min_market_cap: 500_000_000,
  max_market_cap_small: 1_500_000_000,
  min_24h_volume: 15_000_000,
  exclude_stables: true,
  include_btc: true,
  risk_appetite: "normaal",
  daytrade_enabled: true,
  only_binance_listed: false,
  paper_default_size_usd: 1000,
  paper_max_open_trades: 15,
  paper_max_per_day: 20,
  paper_fees_bps: 10,
  paper_slippage_bps: 5,
  paper_use_next_candle_close: true,
  paper_auto_expire_hours_daytrade: 12,
  paper_auto_expire_days_swing: 14,
};

export function getSettings(): Settings {
  const row = db
    .prepare(
      `SELECT telegram_bot_token, telegram_chat_id, ntfy_topic, scan_interval_minutes,
              daytrade_interval_seconds, min_market_cap, max_market_cap_small, min_24h_volume,
              exclude_stables, include_btc, risk_appetite, daytrade_enabled, only_binance_listed,
              paper_default_size_usd, paper_max_open_trades, paper_max_per_day, paper_fees_bps,
              paper_slippage_bps, paper_use_next_candle_close, paper_auto_expire_hours_daytrade,
              paper_auto_expire_days_swing
       FROM settings WHERE id = 1`
    )
    .get() as SettingsRow | undefined;

  if (!row) {
    return {
      ...DEFAULTS,
      telegram_bot_token: process.env.TELEGRAM_BOT_TOKEN || "",
      telegram_chat_id: process.env.TELEGRAM_CHAT_ID || "",
      ntfy_topic: process.env.NTFY_TOPIC || "",
      scan_interval_minutes: Number(process.env.SCAN_INTERVAL_MINUTES) || 5,
      daytrade_interval_seconds: Number(process.env.DAYTRADE_INTERVAL_SECONDS) || 60,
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
    paper_default_size_usd: row.paper_default_size_usd ?? DEFAULTS.paper_default_size_usd,
    paper_max_open_trades: row.paper_max_open_trades ?? DEFAULTS.paper_max_open_trades,
    paper_max_per_day: row.paper_max_per_day ?? DEFAULTS.paper_max_per_day,
    paper_fees_bps: row.paper_fees_bps ?? DEFAULTS.paper_fees_bps,
    paper_slippage_bps: row.paper_slippage_bps ?? DEFAULTS.paper_slippage_bps,
    paper_use_next_candle_close: row.paper_use_next_candle_close === undefined ? DEFAULTS.paper_use_next_candle_close : !!row.paper_use_next_candle_close,
    paper_auto_expire_hours_daytrade: row.paper_auto_expire_hours_daytrade ?? DEFAULTS.paper_auto_expire_hours_daytrade,
    paper_auto_expire_days_swing: row.paper_auto_expire_days_swing ?? DEFAULTS.paper_auto_expire_days_swing,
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
      only_binance_listed = @only_binance_listed,
      paper_default_size_usd = @paper_default_size_usd,
      paper_max_open_trades = @paper_max_open_trades,
      paper_max_per_day = @paper_max_per_day,
      paper_fees_bps = @paper_fees_bps,
      paper_slippage_bps = @paper_slippage_bps,
      paper_use_next_candle_close = @paper_use_next_candle_close,
      paper_auto_expire_hours_daytrade = @paper_auto_expire_hours_daytrade,
      paper_auto_expire_days_swing = @paper_auto_expire_days_swing
     WHERE id = 1`
  ).run({
    ...next,
    exclude_stables: next.exclude_stables ? 1 : 0,
    include_btc: next.include_btc ? 1 : 0,
    daytrade_enabled: next.daytrade_enabled ? 1 : 0,
    only_binance_listed: next.only_binance_listed ? 1 : 0,
    paper_use_next_candle_close: next.paper_use_next_candle_close ? 1 : 0,
  });

  return next;
}
