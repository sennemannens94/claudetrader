"use client";

import { useEffect, useState } from "react";

interface SettingsDTO {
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
  risk_appetite: "conservatief" | "normaal" | "agressief";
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

export default function InstellingenPage() {
  const [settings, setSettings] = useState<SettingsDTO | null>(null);
  const [saving, setSaving] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [testStatus, setTestStatus] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/settings")
      .then((r) => r.json())
      .then(setSettings);
  }, []);

  function update<K extends keyof SettingsDTO>(key: K, value: SettingsDTO[K]) {
    setSettings((s) => (s ? { ...s, [key]: value } : s));
  }

  async function persistSettings(): Promise<boolean> {
    if (!settings) return false;
    try {
      const res = await fetch("/api/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(settings),
      });
      return res.ok;
    } catch {
      return false;
    }
  }

  async function save() {
    setSaving(true);
    setSaveStatus(null);
    const ok = await persistSettings();
    setSaveStatus(
      ok
        ? "Opgeslagen ✓ (herstart de dev-server om nieuwe scan-intervallen toe te passen)"
        : "Opslaan mislukt"
    );
    setSaving(false);
  }

  async function runManualScan() {
    setScanStatus("bezig met scannen...");
    try {
      const res = await fetch("/api/scan", { method: "POST" });
      const json = await res.json();
      setScanStatus(
        `Klaar: ${json.swing.count} aanbevelingen (${json.swing.source}), ${json.daytrade.count} daytrade-setups, ${json.exits.triggered} exit-alert(s), ${json.paper.actions} paper-actie(s).`
      );
    } catch {
      setScanStatus("Scan mislukt");
    }
  }

  async function sendTest() {
    setTestStatus("instellingen opslaan...");
    const saved = await persistSettings();
    if (!saved) {
      setTestStatus("Mislukt: kon instellingen niet opslaan vóór het testen");
      return;
    }
    setTestStatus("testmelding versturen...");
    try {
      const res = await fetch("/api/alerts/test", { method: "POST" });
      const json = await res.json();
      if (!json.ok) {
        setTestStatus(`Mislukt: ${json.reason}`);
      } else if (json.warning) {
        setTestStatus(`Deels verstuurd — let op: ${json.warning}`);
      } else {
        setTestStatus("Testmelding verstuurd ✓ (Telegram + ntfy)");
      }
    } catch {
      setTestStatus("Mislukt: netwerkfout");
    }
  }

  if (!settings) {
    return <div className="card h-96 animate-pulse bg-base-800/60" />;
  }

  return (
    <div className="flex flex-col gap-6">
      <h1 className="text-xl font-semibold">Instellingen</h1>

      <div className="card">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Meldingen</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Telegram bot token">
            <input
              className="input"
              type="password"
              value={settings.telegram_bot_token}
              onChange={(e) => update("telegram_bot_token", e.target.value)}
              placeholder="123456:ABC-def..."
            />
          </Field>
          <Field label="Telegram chat id">
            <input
              className="input"
              value={settings.telegram_chat_id}
              onChange={(e) => update("telegram_chat_id", e.target.value)}
              placeholder="123456789"
            />
          </Field>
          <Field label="ntfy topic (optioneel)">
            <input
              className="input"
              value={settings.ntfy_topic}
              onChange={(e) => update("ntfy_topic", e.target.value)}
              placeholder="mijn-crypto-radar-xyz"
            />
          </Field>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <button className="btn-secondary" onClick={sendTest}>
            Stuur testmelding
          </button>
          {testStatus && <span className="text-sm text-slate-400">{testStatus}</span>}
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Scans</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Scan-interval swing (minuten)">
            <input
              className="input"
              type="number"
              min={1}
              value={settings.scan_interval_minutes}
              onChange={(e) => update("scan_interval_minutes", Number(e.target.value))}
            />
          </Field>
          <Field label="Scan-interval daytrade (seconden)">
            <input
              className="input"
              type="number"
              min={30}
              value={settings.daytrade_interval_seconds}
              onChange={(e) => update("daytrade_interval_seconds", Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.daytrade_enabled}
              onChange={(e) => update("daytrade_enabled", e.target.checked)}
            />
            Daytrade-scans aan
          </label>
        </div>
        <div className="mt-4 flex items-center gap-3 border-t border-base-700 pt-4">
          <button className="btn-secondary" onClick={runManualScan}>
            Draai scan nu handmatig
          </button>
          {scanStatus && <span className="text-sm text-slate-400">{scanStatus}</span>}
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Universum-filters</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Min. market cap (large cap, $)">
            <input
              className="input"
              type="number"
              value={settings.min_market_cap}
              onChange={(e) => update("min_market_cap", Number(e.target.value))}
            />
          </Field>
          <Field label="Max. market cap voor 'smaller potential' ($)">
            <input
              className="input"
              type="number"
              value={settings.max_market_cap_small}
              onChange={(e) => update("max_market_cap_small", Number(e.target.value))}
            />
          </Field>
          <Field label="Min. 24u volume ($)">
            <input
              className="input"
              type="number"
              value={settings.min_24h_volume}
              onChange={(e) => update("min_24h_volume", Number(e.target.value))}
            />
          </Field>
          <Field label="Risk appetite">
            <select
              className="input"
              value={settings.risk_appetite}
              onChange={(e) => update("risk_appetite", e.target.value as SettingsDTO["risk_appetite"])}
            >
              <option value="conservatief">Conservatief</option>
              <option value="normaal">Normaal</option>
              <option value="agressief">Agressief</option>
            </select>
          </Field>
        </div>
        <div className="mt-3 flex flex-wrap gap-4">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.exclude_stables}
              onChange={(e) => update("exclude_stables", e.target.checked)}
            />
            Stablecoins uitsluiten
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.include_btc}
              onChange={(e) => update("include_btc", e.target.checked)}
            />
            BTC meenemen
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.only_binance_listed}
              onChange={(e) => update("only_binance_listed", e.target.checked)}
            />
            Alleen Binance-listed coins
          </label>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Paper Lab</h2>
        <p className="mb-3 text-xs text-slate-500">
          Elke verstuurde alert wordt automatisch een simulatie-trade. Geen echte orders, alleen publieke prijzen.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Paper-inzet per trade ($)">
            <input
              className="input"
              type="number"
              min={1}
              value={settings.paper_default_size_usd}
              onChange={(e) => update("paper_default_size_usd", Number(e.target.value))}
            />
          </Field>
          <Field label="Max. open paper-trades">
            <input
              className="input"
              type="number"
              min={1}
              value={settings.paper_max_open_trades}
              onChange={(e) => update("paper_max_open_trades", Number(e.target.value))}
            />
          </Field>
          <Field label="Max. nieuwe paper-trades per dag">
            <input
              className="input"
              type="number"
              min={1}
              value={settings.paper_max_per_day}
              onChange={(e) => update("paper_max_per_day", Number(e.target.value))}
            />
          </Field>
          <Field label="Fees per kant (bps, 10 = 0,10%)">
            <input
              className="input"
              type="number"
              min={0}
              value={settings.paper_fees_bps}
              onChange={(e) => update("paper_fees_bps", Number(e.target.value))}
            />
          </Field>
          <Field label="Slippage (bps)">
            <input
              className="input"
              type="number"
              min={0}
              value={settings.paper_slippage_bps}
              onChange={(e) => update("paper_slippage_bps", Number(e.target.value))}
            />
          </Field>
          <Field label="Auto-expire daytrade (uren)">
            <input
              className="input"
              type="number"
              min={1}
              value={settings.paper_auto_expire_hours_daytrade}
              onChange={(e) => update("paper_auto_expire_hours_daytrade", Number(e.target.value))}
            />
          </Field>
          <Field label="Auto-expire swing (dagen)">
            <input
              className="input"
              type="number"
              min={1}
              value={settings.paper_auto_expire_days_swing}
              onChange={(e) => update("paper_auto_expire_days_swing", Number(e.target.value))}
            />
          </Field>
        </div>
        <div className="mt-3">
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={settings.paper_use_next_candle_close}
              onChange={(e) => update("paper_use_next_candle_close", e.target.checked)}
            />
            Vul tegen live prijs bij fill i.p.v. exacte signaalprijs (aanbevolen)
          </label>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button className="btn-primary" disabled={saving} onClick={save}>
          {saving ? "opslaan..." : "Instellingen opslaan"}
        </button>
        {saveStatus && <span className="text-sm text-slate-400">{saveStatus}</span>}
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="text-slate-400">{label}</span>
      {children}
    </label>
  );
}
