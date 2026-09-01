export function ScoreBadge({ score }: { score: number }) {
  const color =
    score >= 75 ? "bg-accent/20 text-accent" : score >= 55 ? "bg-warn/20 text-warn" : "bg-danger/20 text-danger";
  return <span className={`badge ${color}`}>Score {Math.round(score)}/100</span>;
}

export function RiskBadge({ risk }: { risk: "laag" | "midden" | "hoog" }) {
  const map = {
    laag: "bg-accent/20 text-accent",
    midden: "bg-warn/20 text-warn",
    hoog: "bg-danger/20 text-danger",
  };
  return <span className={`badge ${map[risk]}`}>Risico: {risk}</span>;
}

export function CategoryBadge({ category }: { category: string }) {
  return <span className="badge bg-base-700 text-slate-300">{category}</span>;
}

export function SourceBadge({ source }: { source: string }) {
  if (source !== "demo") return null;
  return (
    <span className="badge bg-warn/20 text-warn" title="Live data niet beschikbaar, dit zijn voorbeeldwaarden">
      demo data
    </span>
  );
}

export function DirectionBadge({ direction }: { direction: "long" | "short" }) {
  return (
    <span className={`badge ${direction === "long" ? "bg-accent/20 text-accent" : "bg-danger/20 text-danger"}`}>
      {direction === "long" ? "Long" : "Short"}
    </span>
  );
}

/** Toont hoe vergelijkbare signalen tot nu toe écht presteerden in Paper Lab (gesloten trades). */
export function TrackRecordBadge({
  winRatePct,
  sampleSize,
}: {
  winRatePct: number | null;
  sampleSize: number | null;
}) {
  if (!sampleSize || sampleSize < 3) return null; // te weinig data om zelfs maar te vermelden
  if (sampleSize < 8) {
    return (
      <span className="badge bg-base-700 text-slate-400" title="Nog te weinig gesloten paper-trades voor een betrouwbaar cijfer">
        trackrecord: nog te weinig data ({sampleSize})
      </span>
    );
  }
  const color = (winRatePct ?? 0) >= 50 ? "bg-accent/20 text-accent" : "bg-danger/20 text-danger";
  return (
    <span className={`badge ${color}`} title="Winrate van vergelijkbare signalen op basis van gesloten paper-trades">
      trackrecord: {Math.round(winRatePct ?? 0)}% winrate ({sampleSize})
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  const map: Record<string, string> = {
    nieuw: "bg-base-700 text-slate-300",
    actief: "bg-accent/20 text-accent",
    "target 1": "bg-accent/20 text-accent",
    "target 2": "bg-accent/20 text-accent",
    "stop geraakt": "bg-danger/20 text-danger",
    "thesis kapot": "bg-danger/20 text-danger",
    verlopen: "bg-base-700 text-slate-500",
  };
  return <span className={`badge ${map[status] ?? "bg-base-700 text-slate-300"}`}>{status}</span>;
}
