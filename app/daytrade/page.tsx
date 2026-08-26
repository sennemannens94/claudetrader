"use client";

import { useEffect, useState, useCallback } from "react";
import DaytradeCard, { type DaytradeDTO } from "@/components/DaytradeCard";
import { StatusBadge } from "@/components/Badges";

interface PositionDTO {
  id: string;
  pair: string;
  kind: string;
  entry: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  status: string;
  currentPrice: number | null;
  pnlPct: number | null;
  takenAt: string;
}

function fmt(n: number): string {
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toFixed(8);
}

export default function DaytradePage() {
  const [setups, setSetups] = useState<DaytradeDTO[]>([]);
  const [positions, setPositions] = useState<PositionDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [setupsRes, positionsRes] = await Promise.all([fetch("/api/daytrade"), fetch("/api/positions")]);
      if (!setupsRes.ok || !positionsRes.ok) throw new Error("Kon daytrade-data niet laden");
      const setupsJson = await setupsRes.json();
      const positionsJson = await positionsRes.json();
      setSetups(setupsJson.items);
      setPositions(positionsJson.items.filter((p: PositionDTO) => p.kind === "daytrade"));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onbekende fout");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30_000);
    return () => clearInterval(interval);
  }, [load]);

  async function closePosition(id: string) {
    await fetch("/api/positions/close", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    load();
  }

  const activePositions = positions.filter((p) => p.status === "actief" || p.status === "target 1");
  const newSetups = setups.filter((s) => s.status === "nieuw");

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Daytrade</h1>
        <p className="mt-1 text-sm text-slate-500">
          Alleen setups met DaytradeScore ≥ 72 en R/R ≥ 1.8 worden getoond. Long/spot-first.
        </p>
      </div>

      {activePositions.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">Actieve posities</h2>
          <div className="overflow-x-auto rounded-xl border border-base-700">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-base-800/60 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Pair</th>
                  <th className="px-3 py-2">Entry</th>
                  <th className="px-3 py-2">Huidige prijs</th>
                  <th className="px-3 py-2">PnL</th>
                  <th className="px-3 py-2">SL</th>
                  <th className="px-3 py-2">TP1/TP2</th>
                  <th className="px-3 py-2">Status</th>
                  <th className="px-3 py-2" />
                </tr>
              </thead>
              <tbody>
                {activePositions.map((p) => (
                  <tr key={p.id} className="border-t border-base-800">
                    <td className="px-3 py-2 font-medium">{p.pair}</td>
                    <td className="px-3 py-2">${fmt(p.entry)}</td>
                    <td className="px-3 py-2">{p.currentPrice !== null ? `$${fmt(p.currentPrice)}` : "—"}</td>
                    <td className={`px-3 py-2 ${p.pnlPct !== null && p.pnlPct >= 0 ? "text-accent" : "text-danger"}`}>
                      {p.pnlPct !== null ? `${p.pnlPct >= 0 ? "+" : ""}${p.pnlPct.toFixed(2)}%` : "—"}
                    </td>
                    <td className="px-3 py-2 text-danger">${fmt(p.stopLoss)}</td>
                    <td className="px-3 py-2">
                      ${fmt(p.takeProfit1)} / ${fmt(p.takeProfit2)}
                    </td>
                    <td className="px-3 py-2">
                      <StatusBadge status={p.status} />
                    </td>
                    <td className="px-3 py-2">
                      <button className="btn-ghost text-xs" onClick={() => closePosition(p.id)}>
                        Sluit handmatig
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Nieuwe setups</h2>
        {loading ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="card h-48 animate-pulse bg-base-800/60" />
            ))}
          </div>
        ) : error ? (
          <p className="text-sm text-danger">{error}</p>
        ) : newSetups.length === 0 ? (
          <p className="text-sm text-slate-500">
            Geen setups die op dit moment de moeite waard zijn. Dat is normaal — de app toont liever niets dan een
            zwakke trade.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {newSetups.map((s) => (
              <DaytradeCard key={s.id} setup={s} onTaken={load} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
