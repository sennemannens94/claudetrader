"use client";

import { useEffect, useState } from "react";
import AlertItem, { type AlertDTO } from "@/components/AlertItem";

export default function AlertsPage() {
  const [alerts, setAlerts] = useState<AlertDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [testStatus, setTestStatus] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch("/api/alerts");
      const json = await res.json();
      setAlerts(json.items);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function sendTest() {
    setTestStatus("bezig...");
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
      load();
    } catch {
      setTestStatus("Mislukt: netwerkfout");
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-xl font-semibold">Alerts</h1>
        <div className="flex items-center gap-3">
          {testStatus && <span className="text-sm text-slate-400">{testStatus}</span>}
          <button className="btn-primary" onClick={sendTest}>
            Stuur testmelding (Telegram + ntfy)
          </button>
        </div>
      </div>

      <div className="card">
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">Cooldown-instellingen</h2>
        <ul className="space-y-1 text-sm text-slate-300">
          <li>Swing-pick: max 1 melding per coin per 6 uur</li>
          <li>Daytrade-setup: max 1 melding per pair per 2 uur</li>
          <li>Exit-alerts (TP1/TP2/stop/thesis-kapot): geen cooldown, wel maximaal 1x per gebeurtenis</li>
          <li>Maximaal 8 nieuwe-kans-alerts per dag; daarna alleen nog exits</li>
        </ul>
        <p className="mt-2 text-xs text-slate-500">
          Wil je deze aanpassen? Ga naar <a href="/instellingen" className="text-accent hover:underline">Instellingen</a>.
        </p>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Geschiedenis</h2>
        {loading ? (
          <div className="space-y-2">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card h-16 animate-pulse bg-base-800/60" />
            ))}
          </div>
        ) : alerts.length === 0 ? (
          <p className="text-sm text-slate-500">Nog geen alerts verstuurd.</p>
        ) : (
          <div className="space-y-2">
            {alerts.map((a) => (
              <AlertItem key={a.id} alert={a} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
