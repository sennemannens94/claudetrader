"use client";

import { useState } from "react";
import { DirectionBadge, SourceBadge, StatusBadge, TrackRecordBadge } from "./Badges";

export interface DaytradeDTO {
  id: string;
  pair: string;
  baseAsset: string;
  timeframe: string;
  direction: "long" | "short";
  entryLow: number;
  entryHigh: number;
  stopLoss: number;
  takeProfit1: number;
  takeProfit2: number;
  rr: number;
  score: number;
  why: string;
  avoidWhen: string;
  status: string;
  source: string;
  historicalWinRatePct: number | null;
  historicalSampleSize: number | null;
}

function fmt(n: number): string {
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toFixed(8);
}

export default function DaytradeCard({ setup, onTaken }: { setup: DaytradeDTO; onTaken?: () => void }) {
  const [taking, setTaking] = useState(false);
  const [taken, setTaken] = useState(setup.status !== "nieuw");

  async function markTaken() {
    setTaking(true);
    try {
      await fetch("/api/daytrade/take", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ setupId: setup.id }),
      });
      setTaken(true);
      onTaken?.();
    } finally {
      setTaking(false);
    }
  }

  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold">{setup.pair}</h3>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <DirectionBadge direction={setup.direction} />
            <span className="badge bg-base-700 text-slate-300">{setup.timeframe}</span>
            <StatusBadge status={setup.status} />
            <SourceBadge source={setup.source} />
            <TrackRecordBadge winRatePct={setup.historicalWinRatePct} sampleSize={setup.historicalSampleSize} />
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold text-accent">Score {setup.score}/100</div>
          <div className="text-xs text-slate-400">R/R {setup.rr.toFixed(2)}</div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <div>
          <div className="text-slate-500">Entry-zone</div>
          <div>${fmt(setup.entryLow)} – ${fmt(setup.entryHigh)}</div>
        </div>
        <div>
          <div className="text-slate-500">Stop-loss</div>
          <div className="text-danger">${fmt(setup.stopLoss)}</div>
        </div>
        <div>
          <div className="text-slate-500">TP1 (1.5R)</div>
          <div className="text-accent">${fmt(setup.takeProfit1)}</div>
        </div>
        <div>
          <div className="text-slate-500">TP2 (2.5R)</div>
          <div className="text-accent">${fmt(setup.takeProfit2)}</div>
        </div>
      </div>

      <p className="text-sm text-slate-300">
        <span className="font-medium text-slate-200">Waarom deze trade de moeite waard is: </span>
        {setup.why}
      </p>
      <p className="text-sm text-slate-400">
        <span className="font-medium text-slate-300">Wanneer NIET nemen: </span>
        {setup.avoidWhen}
      </p>

      <div className="flex flex-wrap gap-2 pt-1">
        <a
          className="btn-primary"
          href={`https://www.binance.com/nl/trade/${setup.baseAsset}_USDT?type=spot`}
          target="_blank"
          rel="noreferrer"
        >
          Open deze trade op Binance
        </a>
        <button className="btn-secondary disabled:opacity-50" disabled={taken || taking} onClick={markTaken}>
          {taken ? "Gemarkeerd als genomen" : taking ? "bezig..." : "Markeer als genomen"}
        </button>
      </div>
    </div>
  );
}
