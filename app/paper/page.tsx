"use client";

import { useEffect, useState, useCallback, Fragment } from "react";
import StatCard from "@/components/StatCard";

type Tab = "open" | "closed" | "skipped" | "report";

interface PaperTradeDTO {
  id: string;
  source: string;
  pair: string;
  status: string;
  entryPrice: number | null;
  stopLoss: number | null;
  takeProfit1: number | null;
  takeProfit2: number | null;
  sizeQuoteUsd: number;
  remainingFraction: number;
  openedAt: string | null;
  closedAt: string | null;
  closePrice: number | null;
  closeReasonLabel: string | null;
  rMultiple: number | null;
  pnlUsd: number | null;
  pnlPct: number | null;
  notes: string | null;
  binanceUrl: string | null;
  category: string | null;
  score: number | null;
  takenLive: boolean;
  skipReason: string | null;
  skipReasonLabel: string | null;
  currentPrice: number | null;
  unrealizedPct: number | null;
  unrealizedPnlUsd: number | null;
  createdAt: string;
}

interface Kpis {
  signalsCount: number;
  openCount: number;
  closedCount: number;
  winRatePct: number | null;
  avgR: number | null;
  totalPnlUsd: number;
  bestTradePnlUsd: number | null;
  worstTradePnlUsd: number | null;
  profitFactor: number | null;
  expectancyUsd: number | null;
}

interface WeeklyReport {
  week: string;
  swingWinRatePct: number | null;
  swingCount: number;
  daytradeWinRatePct: number | null;
  daytradeCount: number;
}
interface CategoryReport {
  category: string;
  totalPnlUsd: number;
  winRatePct: number | null;
  count: number;
}
interface ScoreFilterReport {
  minScore: number;
  count: number;
  winRatePct: number | null;
  totalPnlUsd: number;
}
interface Report {
  perWeek: WeeklyReport[];
  perCategory: CategoryReport[];
  scoreFilter: ScoreFilterReport[];
}
interface SkippedMomentum {
  id: string;
  pair: string;
  skipReason: string | null;
  movePct: number | null;
  referencePrice: number | null;
  currentPrice: number | null;
}

const TABS: { key: Tab; label: string }[] = [
  { key: "open", label: "Open" },
  { key: "closed", label: "Gesloten" },
  { key: "skipped", label: "Overgeslagen" },
  { key: "report", label: "Rapport" },
];

function fmtUsd(n: number): string {
  const sign = n >= 0 ? "+" : "";
  return `${sign}$${n.toFixed(2)}`;
}
function fmtPrice(n: number | null): string {
  if (n === null) return "—";
  if (n >= 100) return n.toFixed(2);
  if (n >= 1) return n.toFixed(4);
  return n.toFixed(8);
}
function fmtPct(n: number | null): string {
  if (n === null) return "—";
  const sign = n >= 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

export default function PaperLabPage() {
  const [tab, setTab] = useState<Tab>("open");
  const [items, setItems] = useState<PaperTradeDTO[]>([]);
  const [kpis, setKpis] = useState<Kpis | null>(null);
  const [report, setReport] = useState<Report | null>(null);
  const [skippedMomentum, setSkippedMomentum] = useState<SkippedMomentum[]>([]);
  const [loading, setLoading] = useState(true);
  const [backfillStatus, setBackfillStatus] = useState<string | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/paper?tab=${tab}`);
      const json = await res.json();
      setItems(json.items);
      setKpis(json.kpis);
      setReport(json.report ?? null);
      setSkippedMomentum(json.skippedMomentum ?? []);
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    load();
    const interval = setInterval(load, 30_000);
    return () => clearInterval(interval);
  }, [load]);

  async function runBackfill() {
    setBackfillStatus("bezig...");
    try {
      const res = await fetch("/api/paper/backfill", { method: "POST" });
      const json = await res.json();
      setBackfillStatus(`Klaar: ${json.processed} alert(s) verwerkt, ${json.errors} fout(en).`);
      load();
    } catch {
      setBackfillStatus("Backfill mislukt");
    }
  }

  async function toggleTakenLive(id: string, current: boolean) {
    await fetch("/api/paper/mark-live", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, takenLive: !current }),
    });
    load();
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">Paper Lab</h1>
          <p className="mt-1 text-sm text-slate-500">
            Elke Telegram-alert wordt hier automatisch als simulatie-trade bijgehouden — geen echte orders, alleen
            publieke prijzen. Zo zie je hoe signalen écht presteerden, ook de signalen die je niet live nam.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {backfillStatus && <span className="text-xs text-slate-500">{backfillStatus}</span>}
          <button className="btn-secondary text-xs" onClick={runBackfill}>
            Backfill paper trades vanaf alerts
          </button>
        </div>
      </div>

      {kpis && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-5">
          <StatCard label="Signalen" value={String(kpis.signalsCount)} />
          <StatCard label="Open paper-trades" value={String(kpis.openCount)} />
          <StatCard
            label="Winrate (gesloten)"
            value={kpis.winRatePct !== null ? `${kpis.winRatePct.toFixed(0)}%` : "—"}
            sub={`${kpis.closedCount} gesloten`}
          />
          <StatCard label="Gem. R" value={kpis.avgR !== null ? kpis.avgR.toFixed(2) : "—"} />
          <StatCard
            label="Totale paper-PnL"
            value={fmtUsd(kpis.totalPnlUsd)}
            tone={kpis.totalPnlUsd >= 0 ? "positive" : "negative"}
          />
          <StatCard
            label="Beste trade"
            value={kpis.bestTradePnlUsd !== null ? fmtUsd(kpis.bestTradePnlUsd) : "—"}
            tone="positive"
          />
          <StatCard
            label="Slechtste trade"
            value={kpis.worstTradePnlUsd !== null ? fmtUsd(kpis.worstTradePnlUsd) : "—"}
            tone="negative"
          />
          <StatCard label="Profit factor" value={kpis.profitFactor !== null ? kpis.profitFactor.toFixed(2) : "—"} />
          <StatCard
            label="Verwachting/trade"
            value={kpis.expectancyUsd !== null ? fmtUsd(kpis.expectancyUsd) : "—"}
            tone={kpis.expectancyUsd !== null && kpis.expectancyUsd >= 0 ? "positive" : "negative"}
          />
        </div>
      )}

      <div className="flex gap-1.5">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              tab === t.key ? "bg-accent text-base-950" : "bg-base-800 text-slate-400 hover:text-slate-100"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="card h-40 animate-pulse bg-base-800/60" />
      ) : tab === "report" && report ? (
        <ReportView report={report} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-base-700">
          <table className="w-full min-w-[900px] text-sm">
            <thead className="bg-base-800/60 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Tijd</th>
                <th className="px-3 py-2">Pair</th>
                <th className="px-3 py-2">Bron</th>
                <th className="px-3 py-2">Entry</th>
                <th className="px-3 py-2">SL</th>
                <th className="px-3 py-2">TP1/TP2</th>
                <th className="px-3 py-2">Nu</th>
                <th className="px-3 py-2">PnL</th>
                <th className="px-3 py-2">Status</th>
                <th className="px-3 py-2" />
              </tr>
            </thead>
            <tbody>
              {items.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-3 py-6 text-center text-slate-500">
                    Niets te tonen in dit tabblad.
                  </td>
                </tr>
              ) : (
                items.map((t) => {
                  const pnl = tab === "open" ? t.unrealizedPnlUsd : t.pnlUsd;
                  const pct = tab === "open" ? t.unrealizedPct : t.pnlPct;
                  return (
                    <Fragment key={t.id}>
                      <tr className="border-t border-base-800">
                        <td className="px-3 py-2 text-xs text-slate-500">
                          {new Date(t.openedAt ?? t.createdAt).toLocaleString("nl-NL")}
                        </td>
                        <td className="px-3 py-2 font-medium">
                          {t.pair}
                          {t.takenLive && (
                            <span className="badge ml-1 bg-accent/20 text-accent" title="Ook live genomen">
                              live
                            </span>
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs text-slate-400">{t.source}</td>
                        <td className="px-3 py-2">${fmtPrice(t.entryPrice)}</td>
                        <td className="px-3 py-2 text-danger">${fmtPrice(t.stopLoss)}</td>
                        <td className="px-3 py-2 text-xs">
                          ${fmtPrice(t.takeProfit1)} / ${fmtPrice(t.takeProfit2)}
                        </td>
                        <td className="px-3 py-2">${fmtPrice(tab === "open" ? t.currentPrice : t.closePrice)}</td>
                        <td className={`px-3 py-2 ${pnl !== null && pnl >= 0 ? "text-accent" : "text-danger"}`}>
                          {pnl !== null ? (
                            <div>
                              {fmtUsd(pnl)}
                              <div className="text-xs text-slate-500">{fmtPct(pct)}</div>
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className="px-3 py-2 text-xs">
                          {t.status === "skipped" ? t.skipReasonLabel : t.closeReasonLabel ?? t.status}
                        </td>
                        <td className="px-3 py-2 text-right">
                          <div className="flex justify-end gap-2">
                            <button
                              className="btn-ghost text-xs"
                              onClick={() => setExpandedId(expandedId === t.id ? null : t.id)}
                            >
                              waarom
                            </button>
                            {t.binanceUrl && (
                              <a className="btn-ghost text-xs" href={t.binanceUrl} target="_blank" rel="noreferrer">
                                Binance
                              </a>
                            )}
                            {tab !== "skipped" && (
                              <button
                                className={`text-xs ${t.takenLive ? "btn-secondary" : "btn-ghost"}`}
                                onClick={() => toggleTakenLive(t.id, t.takenLive)}
                                title="Markeer als wat ik live wél nam (telt niet dubbel mee)"
                              >
                                {t.takenLive ? "✓ live genomen" : "markeer: live genomen"}
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                      {expandedId === t.id && (
                        <tr className="border-t border-base-800 bg-base-800/40">
                          <td colSpan={10} className="px-3 py-3 text-sm text-slate-300">
                            {t.notes || "Geen extra toelichting beschikbaar."}
                            {t.category && <span className="ml-2 text-slate-500">Categorie: {t.category}</span>}
                            {t.score !== null && <span className="ml-2 text-slate-500">Score: {t.score}</span>}
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      )}

      {tab === "skipped" && skippedMomentum.length > 0 && (
        <div>
          <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">
            Wat gebeurde er na het overslaan?
          </h2>
          <div className="space-y-1 text-sm">
            {skippedMomentum.map((m) => (
              <div key={m.id} className="card flex items-center justify-between">
                <span>
                  {m.pair} <span className="text-slate-500">({m.skipReason})</span>
                </span>
                <span className={m.movePct !== null && m.movePct >= 0 ? "text-accent" : "text-danger"}>
                  {fmtPct(m.movePct)} sinds signaal
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ReportView({ report }: { report: Report }) {
  return (
    <div className="flex flex-col gap-6">
      <div>
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">Winrate per week</h2>
        {report.perWeek.length === 0 ? (
          <p className="text-sm text-slate-500">Nog geen gesloten trades om per week te rapporteren.</p>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-base-700">
            <table className="w-full min-w-[500px] text-sm">
              <thead className="bg-base-800/60 text-left text-xs uppercase text-slate-500">
                <tr>
                  <th className="px-3 py-2">Week van</th>
                  <th className="px-3 py-2">Swing winrate</th>
                  <th className="px-3 py-2">Daytrade winrate</th>
                </tr>
              </thead>
              <tbody>
                {report.perWeek.map((w) => (
                  <tr key={w.week} className="border-t border-base-800">
                    <td className="px-3 py-2">{w.week}</td>
                    <td className="px-3 py-2">
                      {w.swingWinRatePct !== null ? `${w.swingWinRatePct.toFixed(0)}% (${w.swingCount})` : "—"}
                    </td>
                    <td className="px-3 py-2">
                      {w.daytradeWinRatePct !== null ? `${w.daytradeWinRatePct.toFixed(0)}% (${w.daytradeCount})` : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">Welke categorieën werken</h2>
        {report.perCategory.length === 0 ? (
          <p className="text-sm text-slate-500">Nog geen data.</p>
        ) : (
          <div className="space-y-1">
            {report.perCategory.map((c) => (
              <div key={c.category} className="card flex items-center justify-between text-sm">
                <span>
                  {c.category} <span className="text-slate-500">({c.count} trades)</span>
                </span>
                <span className="flex gap-3">
                  <span>{c.winRatePct !== null ? `${c.winRatePct.toFixed(0)}% winrate` : "—"}</span>
                  <span className={c.totalPnlUsd >= 0 ? "text-accent" : "text-danger"}>{fmtUsd(c.totalPnlUsd)}</span>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-medium uppercase tracking-wide text-slate-400">
          Als ik alleen trades met score ≥ X had genomen
        </h2>
        <div className="overflow-x-auto rounded-xl border border-base-700">
          <table className="w-full min-w-[500px] text-sm">
            <thead className="bg-base-800/60 text-left text-xs uppercase text-slate-500">
              <tr>
                <th className="px-3 py-2">Min. score</th>
                <th className="px-3 py-2">Aantal</th>
                <th className="px-3 py-2">Winrate</th>
                <th className="px-3 py-2">Totale PnL</th>
              </tr>
            </thead>
            <tbody>
              {report.scoreFilter.map((s) => (
                <tr key={s.minScore} className="border-t border-base-800">
                  <td className="px-3 py-2">{s.minScore}</td>
                  <td className="px-3 py-2">{s.count}</td>
                  <td className="px-3 py-2">{s.winRatePct !== null ? `${s.winRatePct.toFixed(0)}%` : "—"}</td>
                  <td className={`px-3 py-2 ${s.totalPnlUsd >= 0 ? "text-accent" : "text-danger"}`}>
                    {fmtUsd(s.totalPnlUsd)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
