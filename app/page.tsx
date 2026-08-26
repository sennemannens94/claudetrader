"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import StatCard from "@/components/StatCard";
import CoinCard, { type RecommendationDTO } from "@/components/CoinCard";
import DaytradeCard, { type DaytradeDTO } from "@/components/DaytradeCard";
import AlertItem, { type AlertDTO } from "@/components/AlertItem";
import { SourceBadge } from "@/components/Badges";

interface MarketData {
  global: { totalMarketCapUsd: number; btcDominance: number; marketCapChange24h: number };
  btc: { price: number; change24h: number | null; change7d: number | null } | null;
  regime: "btc-led" | "rotatie";
  source: string;
}

type FilterKey = "all" | "large" | "small" | "binance";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Alle" },
  { key: "large", label: "Large cap" },
  { key: "small", label: "Mid/small cap" },
  { key: "binance", label: "Alleen Binance" },
];

function fmtUsd(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}mld`;
  return `$${n.toLocaleString("nl-NL")}`;
}

export default function DashboardPage() {
  const [market, setMarket] = useState<MarketData | null>(null);
  const [recs, setRecs] = useState<RecommendationDTO[]>([]);
  const [setups, setSetups] = useState<DaytradeDTO[]>([]);
  const [alerts, setAlerts] = useState<AlertDTO[]>([]);
  const [filter, setFilter] = useState<FilterKey>("all");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const universe = filter === "large" ? "large" : filter === "small" ? "small" : "all";
        const onlyBinance = filter === "binance" ? "true" : "false";
        const [marketRes, recsRes, setupsRes, alertsRes] = await Promise.all([
          fetch("/api/market"),
          fetch(`/api/recommendations?universe=${universe}&onlyBinance=${onlyBinance}&limit=5`),
          fetch("/api/daytrade"),
          fetch("/api/alerts"),
        ]);
        if (!marketRes.ok || !recsRes.ok || !setupsRes.ok || !alertsRes.ok) {
          throw new Error("Een van de API-aanroepen faalde");
        }
        const marketJson = await marketRes.json();
        const recsJson = await recsRes.json();
        const setupsJson = await setupsRes.json();
        const alertsJson = await alertsRes.json();
        if (cancelled) return;
        setMarket(marketJson);
        setRecs(recsJson.items);
        setSetups(setupsJson.items.slice(0, 3));
        setAlerts(alertsJson.items.slice(0, 5));
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Onbekende fout bij laden");
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => {
      cancelled = true;
    };
  }, [filter]);

  return (
    <div className="flex flex-col gap-8">
      <div>
        <div className="mb-3 flex items-center justify-between">
          <h1 className="text-xl font-semibold">Marktstatus</h1>
          {market && <SourceBadge source={market.source} />}
        </div>
        {loading && !market ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[1, 2, 3, 4].map((i) => (
              <div key={i} className="card h-20 animate-pulse bg-base-800/60" />
            ))}
          </div>
        ) : market ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="BTC-prijs" value={market.btc ? fmtUsd(market.btc.price) : "—"} />
            <StatCard label="BTC-dominantie" value={`${market.global.btcDominance.toFixed(1)}%`} />
            <StatCard label="Totale marktkap" value={fmtUsd(market.global.totalMarketCapUsd)} />
            <StatCard
              label="Regime"
              value={market.regime === "btc-led" ? "BTC-led" : "Rotatie naar alts"}
              tone={market.regime === "rotatie" ? "positive" : "neutral"}
            />
          </div>
        ) : (
          <p className="text-sm text-danger">{error ?? "Kon marktdata niet laden"}</p>
        )}
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Top 5 swing-aanbevelingen</h2>
          <div className="flex gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                  filter === f.key ? "bg-accent text-base-950" : "bg-base-800 text-slate-400 hover:text-slate-100"
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
        {loading ? (
          <div className="grid gap-4 lg:grid-cols-2">
            {[1, 2].map((i) => (
              <div key={i} className="card h-40 animate-pulse bg-base-800/60" />
            ))}
          </div>
        ) : recs.length === 0 ? (
          <p className="text-sm text-slate-500">Geen aanbevelingen gevonden voor dit filter.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {recs.map((r) => (
              <CoinCard key={r.id} rec={r} />
            ))}
          </div>
        )}
        <div className="mt-3">
          <Link href="/aanbevelingen" className="text-sm text-accent hover:underline">
            Alle aanbevelingen bekijken →
          </Link>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold">Top 3 daytrade-setups</h2>
        {loading ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {[1, 2, 3].map((i) => (
              <div key={i} className="card h-40 animate-pulse bg-base-800/60" />
            ))}
          </div>
        ) : setups.length === 0 ? (
          <p className="text-sm text-slate-500">
            Geen setups die de kwaliteitsdrempel (score ≥ 72, R/R ≥ 1.8) halen op dit moment.
          </p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-3">
            {setups.map((s) => (
              <DaytradeCard key={s.id} setup={s} />
            ))}
          </div>
        )}
        <div className="mt-3">
          <Link href="/daytrade" className="text-sm text-accent hover:underline">
            Naar Daytrade-pagina →
          </Link>
        </div>
      </div>

      <div>
        <h2 className="mb-3 text-lg font-semibold">Laatste alerts</h2>
        {loading ? (
          <div className="space-y-2">
            {[1, 2].map((i) => (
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
        <div className="mt-3">
          <Link href="/alerts" className="text-sm text-accent hover:underline">
            Volledige alertgeschiedenis →
          </Link>
        </div>
      </div>
    </div>
  );
}
