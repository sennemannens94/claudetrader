"use client";

import { useEffect, useState } from "react";
import CoinCard, { type RecommendationDTO } from "@/components/CoinCard";
import { SourceBadge } from "@/components/Badges";

type FilterKey = "all" | "large" | "small" | "binance";

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: "all", label: "Alle" },
  { key: "large", label: "Large cap" },
  { key: "small", label: "Mid/small cap" },
  { key: "binance", label: "Alleen Binance" },
];

export default function AanbevelingenPage() {
  const [filter, setFilter] = useState<FilterKey>("all");
  const [recs, setRecs] = useState<RecommendationDTO[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [source, setSource] = useState<string>("live");

  useEffect(() => {
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError(null);
      try {
        const universe = filter === "large" ? "large" : filter === "small" ? "small" : "all";
        const onlyBinance = filter === "binance" ? "true" : "false";
        const res = await fetch(`/api/recommendations?universe=${universe}&onlyBinance=${onlyBinance}`);
        if (!res.ok) throw new Error("Kon aanbevelingen niet laden");
        const json = await res.json();
        if (cancelled) return;
        setRecs(json.items);
        if (json.items[0]) setSource(json.items[0].source);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Onbekende fout");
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
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <h1 className="text-xl font-semibold">Aanbevelingen</h1>
          {recs.length > 0 && <SourceBadge source={source} />}
        </div>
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
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="card h-48 animate-pulse bg-base-800/60" />
          ))}
        </div>
      ) : error ? (
        <p className="text-sm text-danger">{error}</p>
      ) : recs.length === 0 ? (
        <p className="text-sm text-slate-500">Geen aanbevelingen gevonden. Probeer een ander filter of wacht op de volgende scan.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {recs.map((r) => (
            <CoinCard key={r.id} rec={r} />
          ))}
        </div>
      )}
    </div>
  );
}
