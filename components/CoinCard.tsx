"use client";

import { useState } from "react";
import { CategoryBadge, RiskBadge, ScoreBadge, SourceBadge, TrackRecordBadge } from "./Badges";

export interface RecommendationDTO {
  id: string;
  coinId: string;
  symbol: string;
  name: string;
  swingScore: number;
  risk: "laag" | "midden" | "hoog";
  confidence: "hoog" | "laag";
  category: string;
  universe: string;
  why: string;
  pluses: string[];
  minuses: string[];
  horizon: string;
  invalidation: string;
  price: number;
  marketCap: number;
  change24h: number | null;
  change7d: number | null;
  change30d: number | null;
  binanceSymbol: string | null;
  binanceFutures: boolean;
  scoreBreakdown: { label: string; points: number; max: number }[];
  source: string;
  historicalWinRatePct: number | null;
  historicalSampleSize: number | null;
  news: { title: string; url: string; source: string; publishedAt: string }[];
}

function timeAgo(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const hours = Math.round(diffMs / (1000 * 60 * 60));
  if (hours < 1) return "recent";
  if (hours < 24) return `${hours}u geleden`;
  return `${Math.round(hours / 24)}d geleden`;
}

function fmtUsd(n: number, small = false): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(2)}mld`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}mln`;
  if (small) return `$${n.toFixed(4)}`;
  return `$${n.toLocaleString("nl-NL", { maximumFractionDigits: 2 })}`;
}

function fmtPct(n: number | null): string {
  if (n === null) return "—";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

function pctColor(n: number | null): string {
  if (n === null) return "text-slate-500";
  return n >= 0 ? "text-accent" : "text-danger";
}

export default function CoinCard({ rec }: { rec: RecommendationDTO }) {
  const [expanded, setExpanded] = useState(false);
  const [testStatus, setTestStatus] = useState<string | null>(null);
  const [watchStatus, setWatchStatus] = useState<string | null>(null);

  async function sendTestAlert() {
    setTestStatus("bezig...");
    try {
      const res = await fetch("/api/alerts/test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: rec.symbol, price: rec.price }),
      });
      const json = await res.json();
      setTestStatus(json.ok ? "verstuurd" : `mislukt: ${json.reason ?? "onbekende fout"}`);
    } catch {
      setTestStatus("mislukt: netwerkfout");
    }
  }

  async function addToWatchlist() {
    setWatchStatus("bezig...");
    try {
      await fetch("/api/watchlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ symbol: rec.symbol, name: rec.name, coingeckoId: rec.coinId, source: "auto" }),
      });
      setWatchStatus("toegevoegd");
    } catch {
      setWatchStatus("mislukt");
    }
  }

  return (
    <div className="card flex flex-col gap-3">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h3 className="text-lg font-semibold">{rec.name}</h3>
            <span className="text-sm text-slate-400">{rec.symbol}</span>
            <SourceBadge source={rec.source} />
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <ScoreBadge score={rec.swingScore} />
            <RiskBadge risk={rec.risk} />
            <CategoryBadge category={rec.category} />
            <TrackRecordBadge winRatePct={rec.historicalWinRatePct} sampleSize={rec.historicalSampleSize} />
            {rec.confidence === "laag" && (
              <span
                className="badge bg-warn/20 text-warn"
                title="Deze coin kon niet zeker aan CoinGecko-data gekoppeld worden; cijfers zijn beperkter (alleen Binance-ticker)."
              >
                lage betrouwbaarheid
              </span>
            )}
          </div>
        </div>
        <div className="text-right">
          <div className="text-lg font-semibold">{fmtUsd(rec.price, rec.price < 1)}</div>
          <div className="text-xs text-slate-400">mcap {fmtUsd(rec.marketCap)}</div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 text-sm">
        <div>
          <div className="text-slate-500">24u</div>
          <div className={pctColor(rec.change24h)}>{fmtPct(rec.change24h)}</div>
        </div>
        <div>
          <div className="text-slate-500">7d</div>
          <div className={pctColor(rec.change7d)}>{fmtPct(rec.change7d)}</div>
        </div>
        <div>
          <div className="text-slate-500">30d</div>
          <div className={pctColor(rec.change30d)}>{fmtPct(rec.change30d)}</div>
        </div>
      </div>

      <p className="text-sm leading-relaxed text-slate-300">{rec.why}</p>

      {rec.news.length > 0 && (
        <div className="rounded-lg bg-base-800/60 p-3">
          <div className="mb-1.5 text-xs font-medium uppercase tracking-wide text-slate-400">📰 In het nieuws</div>
          <ul className="space-y-1.5">
            {rec.news.map((n) => (
              <li key={n.url} className="text-sm">
                <a href={n.url} target="_blank" rel="noreferrer" className="text-slate-300 hover:text-accent hover:underline">
                  {n.title}
                </a>
                <span className="ml-1.5 text-xs text-slate-500">
                  — {n.source}, {timeAgo(n.publishedAt)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-accent">Pluspunten</div>
          <ul className="space-y-1 text-sm text-slate-300">
            {rec.pluses.map((p) => (
              <li key={p} className="flex gap-1.5">
                <span className="text-accent">+</span>
                {p}
              </li>
            ))}
          </ul>
        </div>
        <div>
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-danger">Minpunten</div>
          <ul className="space-y-1 text-sm text-slate-300">
            {rec.minuses.map((m) => (
              <li key={m} className="flex gap-1.5">
                <span className="text-danger">−</span>
                {m}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="text-sm text-slate-400">
        <div>Horizon: {rec.horizon}</div>
        <div>{rec.invalidation}</div>
      </div>

      <button
        className="text-left text-xs text-slate-500 hover:text-slate-300"
        onClick={() => setExpanded((v) => !v)}
      >
        {expanded ? "Verberg scoreopbouw ▲" : "Toon scoreopbouw ▼"}
      </button>
      {expanded && (
        <div className="space-y-1 rounded-lg bg-base-800/60 p-3 text-xs">
          {rec.scoreBreakdown.map((b) => (
            <div key={b.label} className="flex items-center justify-between gap-2">
              <span className="text-slate-400">{b.label}</span>
              <div className="flex items-center gap-2">
                <div className="h-1.5 w-24 overflow-hidden rounded-full bg-base-700">
                  <div
                    className="h-full bg-accent"
                    style={{ width: `${b.max > 0 ? Math.max(0, (b.points / b.max) * 100) : 0}%` }}
                  />
                </div>
                <span className="w-14 text-right text-slate-300">
                  {b.points}/{b.max}
                </span>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {rec.binanceSymbol ? (
          <a
            className="btn-primary"
            href={`https://www.binance.com/nl/trade/${rec.symbol}_USDT?type=spot`}
            target="_blank"
            rel="noreferrer"
          >
            Open spot op Binance
          </a>
        ) : (
          <span className="btn-secondary cursor-not-allowed opacity-50">Niet op Binance</span>
        )}
        {rec.binanceFutures && (
          <a
            className="btn-secondary"
            href={`https://www.binance.com/nl/futures/${rec.symbol}USDT`}
            target="_blank"
            rel="noreferrer"
          >
            Open futures
          </a>
        )}
        <button className="btn-ghost" onClick={addToWatchlist}>
          {watchStatus ?? "Zet op watchlist"}
        </button>
        <button className="btn-ghost" onClick={sendTestAlert}>
          {testStatus ?? "Stuur test-alert"}
        </button>
      </div>
    </div>
  );
}
