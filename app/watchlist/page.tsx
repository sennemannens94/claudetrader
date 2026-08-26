"use client";

import { useEffect, useState } from "react";
import type { RecommendationDTO } from "@/components/CoinCard";
import { ScoreBadge } from "@/components/Badges";

interface WatchItemDTO {
  id: string;
  symbol: string;
  name: string;
  note: string | null;
  source: string;
  createdAt: string;
}

export default function WatchlistPage() {
  const [items, setItems] = useState<WatchItemDTO[]>([]);
  const [suggestions, setSuggestions] = useState<RecommendationDTO[]>([]);
  const [symbol, setSymbol] = useState("");
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    try {
      const [watchRes, recsRes] = await Promise.all([
        fetch("/api/watchlist"),
        fetch("/api/recommendations?universe=small&limit=8"),
      ]);
      const watchJson = await watchRes.json();
      const recsJson = await recsRes.json();
      setItems(watchJson.items);
      setSuggestions(recsJson.items);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function addManual(e: React.FormEvent) {
    e.preventDefault();
    if (!symbol.trim()) return;
    await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol, name: name || symbol, note, source: "manual" }),
    });
    setSymbol("");
    setName("");
    setNote("");
    load();
  }

  async function addFromSuggestion(rec: RecommendationDTO) {
    await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ symbol: rec.symbol, name: rec.name, coingeckoId: rec.coinId, source: "auto" }),
    });
    load();
  }

  async function remove(id: string) {
    await fetch(`/api/watchlist?id=${id}`, { method: "DELETE" });
    load();
  }

  const watchedSymbols = new Set(items.map((i) => i.symbol));

  return (
    <div className="flex flex-col gap-8">
      <div>
        <h1 className="text-xl font-semibold">Watchlist</h1>
        <p className="mt-1 text-sm text-slate-500">Handmatig toegevoegde coins en automatisch gevonden kleinere coins met potentie.</p>
      </div>

      <div className="card">
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Handmatig toevoegen</h2>
        <form onSubmit={addManual} className="grid gap-3 sm:grid-cols-[120px_1fr_2fr_auto]">
          <input
            className="rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm"
            placeholder="Ticker (bv. SOL)"
            value={symbol}
            onChange={(e) => setSymbol(e.target.value.toUpperCase())}
          />
          <input
            className="rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm"
            placeholder="Naam (optioneel)"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <input
            className="rounded-lg border border-base-600 bg-base-800 px-3 py-2 text-sm"
            placeholder="Notitie (optioneel)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
          <button type="submit" className="btn-primary">
            Toevoegen
          </button>
        </form>
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">Mijn watchlist</h2>
        {loading ? (
          <div className="card h-24 animate-pulse bg-base-800/60" />
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-500">Nog geen coins op je watchlist.</p>
        ) : (
          <div className="space-y-2">
            {items.map((item) => (
              <div key={item.id} className="card flex items-center justify-between">
                <div>
                  <div className="font-medium">
                    {item.name} <span className="text-slate-500">{item.symbol}</span>
                    {item.source === "auto" && (
                      <span className="badge ml-2 bg-base-700 text-slate-400">auto-gevonden</span>
                    )}
                  </div>
                  {item.note && <div className="text-sm text-slate-400">{item.note}</div>}
                </div>
                <button className="btn-ghost text-xs" onClick={() => remove(item.id)}>
                  Verwijderen
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-3 text-sm font-medium uppercase tracking-wide text-slate-400">
          Automatisch gevonden: kleinere coins met potentie
        </h2>
        {loading ? (
          <div className="card h-24 animate-pulse bg-base-800/60" />
        ) : suggestions.length === 0 ? (
          <p className="text-sm text-slate-500">Geen suggesties op dit moment.</p>
        ) : (
          <div className="space-y-2">
            {suggestions.map((rec) => (
              <div key={rec.id} className="card flex items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <ScoreBadge score={rec.swingScore} />
                  <div>
                    <div className="font-medium">
                      {rec.name} <span className="text-slate-500">{rec.symbol}</span>
                    </div>
                    <div className="text-xs text-slate-500">{rec.category}</div>
                  </div>
                </div>
                <button
                  className="btn-secondary text-xs disabled:opacity-50"
                  disabled={watchedSymbols.has(rec.symbol)}
                  onClick={() => addFromSuggestion(rec)}
                >
                  {watchedSymbols.has(rec.symbol) ? "Op watchlist" : "Toevoegen"}
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
