"use client";

import { useState } from "react";
import StatCard from "@/components/StatCard";

interface BacktestSignalDTO {
  pair: string;
  signalTime: string;
  score: number;
  rr: number;
  entrySignalPrice: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  outcome: {
    closeReason: "tp2" | "stop" | "be_stop" | "expired";
    closePrice: number;
    pnlUsd: number;
    rMultiple: number;
    barsToResolve: number;
    tp1Hit: boolean;
  };
}

interface BacktestSummaryDTO {
  signalCount: number;
  winRatePct: number | null;
  avgR: number | null;
  totalPnlUsd: number;
  profitFactor: number | null;
}

interface BacktestResultDTO {
  signals: BacktestSignalDTO[];
  summary: BacktestSummaryDTO;
  pairsScanned: string[];
  daysScanned: number;
}

function fmtPrice(n: number): string {
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toFixed(8);
}
function fmtUsd(n: number): string {
  const sign = n >= 0 ? "+" : "";
  return `${sign}$${n.toFixed(2)}`;
}

const CLOSE_REASON_LABEL: Record<string, string> = {
  tp2: "TP2 geraakt",
  stop: "stop-loss geraakt",
  be_stop: "break-even stop na TP1",
  expired: "verlopen (geen niveau geraakt)",
};

export default function BacktestPage() {
  const [days, setDays] = useState(14);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<BacktestResultDTO | null>(null);

  async function runBacktest() {
    setLoading(true);
    setError(null);
    try {
      const clampedDays = Math.min(30, Math.max(1, days));
      const res = await fetch("/api/backtest/daytrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ days: clampedDays }),
      });
      if (!res.ok) throw new Error("Backtest mislukt");
      const json = (await res.json()) as BacktestResultDTO;
      setResult(json);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Onbekende fout");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-xl font-semibold">Backtest</h1>
        <p className="mt-1 text-sm text-slate-500">
          Speelt de daytrade-heuristiek (dezelfde als de live scanner) af tegen historische Binance-candles: welke
          setups had de app de afgelopen periode gevonden, en hoe hadden die écht gepresteerd? Simulatie op basis
          van publieke koersdata — geen echte orders.
        </p>
      </div>

      <div className="card flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-sm">
          <span className="text-slate-400">Dagen terug (max. 30)</span>
          <input
            className="input w-32"
            type="number"
            min={1}
            max={30}
            value={days}
            onChange={(e) => setDays(Number(e.target.value))}
          />
        </label>
        <button className="btn-primary" disabled={loading} onClick={runBacktest}>
          {loading ? "bezig..." : "Draai backtest"}
        </button>
        {loading && (
          <span className="text-xs text-slate-500">
            Dit kan tot een minuut duren (historische candles ophalen + doorrekenen)...
          </span>
        )}
        {error && <span className="text-sm text-danger">{error}</span>}
      </div>

      {result && (
        <>
          <div>
            <p className="mb-3 text-xs text-slate-500">
              {result.pairsScanned.length} pairs gescand over {result.daysScanned} dagen: {result.pairsScanned.join(", ")}
            </p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <StatCard label="Signalen" value={String(result.summary.signalCount)} />
              <StatCard
                label="Winrate"
                value={result.summary.winRatePct !== null ? `${result.summary.winRatePct.toFixed(0)}%` : "—"}
              />
              <StatCard label="Gem. R" value={result.summary.avgR !== null ? result.summary.avgR.toFixed(2) : "—"} />
              <StatCard
                label="Totale PnL"
                value={fmtUsd(result.summary.totalPnlUsd)}
                tone={result.summary.totalPnlUsd >= 0 ? "positive" : "negative"}
              />
              <StatCard
                label="Profit factor"
                value={result.summary.profitFactor !== null ? result.summary.profitFactor.toFixed(2) : "—"}
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-base-700">
            <table className="w-full min-w-[900px] text-sm">
              <thead className="bg-base-800/60 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Signaaltijd</th>
                  <th className="px-3 py-2">Pair</th>
                  <th className="px-3 py-2">Score / R:R</th>
                  <th className="px-3 py-2">Entry</th>
                  <th className="px-3 py-2">SL</th>
                  <th className="px-3 py-2">TP1/TP2</th>
                  <th className="px-3 py-2">Uitkomst</th>
                  <th className="px-3 py-2">R / PnL</th>
                  <th className="px-3 py-2">Candles</th>
                </tr>
              </thead>
              <tbody>
                {result.signals.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="px-3 py-6 text-center text-slate-500">
                      Geen signalen gevonden in deze periode.
                    </td>
                  </tr>
                ) : (
                  result.signals.map((s, idx) => (
                    <tr key={`${s.pair}-${s.signalTime}-${idx}`} className="border-t border-base-800">
                      <td className="px-3 py-2 text-xs text-slate-500">
                        {new Date(s.signalTime).toLocaleString("nl-NL")}
                      </td>
                      <td className="px-3 py-2 font-medium">{s.pair}</td>
                      <td className="px-3 py-2 text-xs">
                        {s.score.toFixed(1)} / {s.rr.toFixed(2)}
                      </td>
                      <td className="px-3 py-2">${fmtPrice(s.entrySignalPrice)}</td>
                      <td className="px-3 py-2 text-danger">${fmtPrice(s.stopLoss)}</td>
                      <td className="px-3 py-2 text-xs">
                        ${fmtPrice(s.takeProfit1)} / ${fmtPrice(s.takeProfit2)}
                      </td>
                      <td className="px-3 py-2 text-xs">{CLOSE_REASON_LABEL[s.outcome.closeReason] ?? s.outcome.closeReason}</td>
                      <td className={`px-3 py-2 ${s.outcome.pnlUsd >= 0 ? "text-accent" : "text-danger"}`}>
                        {s.outcome.rMultiple >= 0 ? "+" : ""}
                        {s.outcome.rMultiple.toFixed(2)}R / {fmtUsd(s.outcome.pnlUsd)}
                      </td>
                      <td className="px-3 py-2 text-xs text-slate-500">{s.outcome.barsToResolve}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
