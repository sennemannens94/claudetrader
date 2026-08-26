import type { ScoreBreakdownItem } from "./scoring";

export interface ExplainInput {
  name: string;
  symbol: string;
  category: string;
  marketCap: number;
  change7d: number | null;
  change30d: number | null;
  volume24h: number;
  isBinanceListed: boolean;
  breakdown: ScoreBreakdownItem[];
  penalties: ScoreBreakdownItem[];
  score: number;
}

export interface ExplainResult {
  why: string;
  pluses: string[];
  minuses: string[];
  invalidation: string;
}

function fmtPct(n: number | null): string {
  if (n === null) return "onbekend";
  const sign = n > 0 ? "+" : "";
  return `${sign}${n.toFixed(1)}%`;
}

function fmtUsd(n: number): string {
  if (n >= 1_000_000_000) return `$${(n / 1_000_000_000).toFixed(1)}mld`;
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(0)}mln`;
  return `$${n.toFixed(0)}`;
}

const CATEGORY_LABEL: Record<string, string> = {
  L1: "layer-1 netwerk",
  DeFi: "DeFi-protocol",
  AI: "AI-gerelateerd project",
  oracle: "oracle-netwerk",
  privacy: "privacy-coin",
  RWA: "real-world-assets project",
  "exchange-token": "exchange-token",
  overig: "project",
};

/**
 * Genereert een Nederlandse, feitelijke uitleg op basis van de scoreonderdelen.
 * Geen marketingtaal — alleen wat de cijfers laten zien en wat het risico is.
 */
export function explainRecommendation(input: ExplainInput): ExplainResult {
  const catLabel = CATEGORY_LABEL[input.category] ?? "project";
  const top = [...input.breakdown].sort((a, b) => b.points - a.points)[0];

  const sentences: string[] = [];

  sentences.push(
    `${input.name} (${input.symbol}) is een ${catLabel} met een marktkap van ${fmtUsd(input.marketCap)}.`
  );

  if (top) {
    sentences.push(
      `De score wordt vooral gedreven door "${top.label.toLowerCase()}" (${top.points}/${top.max} punten): ${describeDriver(top.label, input)}.`
    );
  }

  sentences.push(
    `Over 7 dagen staat de prijs op ${fmtPct(input.change7d)} en over 30 dagen op ${fmtPct(input.change30d)}, bij een 24u-volume van ${fmtUsd(input.volume24h)}.`
  );

  if (input.isBinanceListed) {
    sentences.push("De coin staat op Binance genoteerd, wat instappen en uitstappen relatief eenvoudig maakt.");
  } else {
    sentences.push("De coin staat (nog) niet met zekerheid op Binance, wat de liquiditeit en handelbaarheid onzekerder maakt.");
  }

  if (input.marketCap > 3_000_000_000) {
    sentences.push(
      `De score is hoog, maar de market cap is al fors (${fmtUsd(input.marketCap)}); de upside is daardoor kleiner dan bij midcaps.`
    );
  } else if (input.marketCap < 300_000_000) {
    sentences.push(
      "Het is een kleinere coin: dat kan meer upside geven, maar ook meer volatiliteit en een dunnere orderbook."
    );
  }

  if (input.penalties.length > 0) {
    sentences.push(
      `Let op: ${input.penalties.map((p) => p.label.toLowerCase()).join(", ")}.`
    );
  }

  const pluses: string[] = [];
  const minuses: string[] = [];

  for (const b of input.breakdown) {
    const ratio = b.max > 0 ? b.points / b.max : 0;
    if (ratio >= 0.6) pluses.push(positivePhrase(b.label));
    if (ratio <= 0.25) minuses.push(negativePhrase(b.label));
  }
  for (const p of input.penalties) {
    minuses.push(p.label);
  }
  if (pluses.length === 0) pluses.push("Voldoet aan de basisfilters voor market cap en volume");
  if (minuses.length === 0) minuses.push("Geen uitgesproken zwaktes gevonden in de huidige data");

  const invalidationLevel = input.change30d !== null && input.change30d < 0 ? "de recente swing-low" : "het 30-daags gemiddelde steunniveau";
  const invalidation = `Thesis is kapot als de prijs op dagbasis sluit onder ${invalidationLevel} — dat signaleert dat het momentum echt omgedraaid is, niet slechts een korte terugval.`;

  return {
    why: sentences.join(" "),
    pluses,
    minuses,
    invalidation,
  };
}

function describeDriver(label: string, input: ExplainInput): string {
  switch (label) {
    case "7d momentum":
      return "de prijsbeweging van de afgelopen week is sterk relatief aan de markt";
    case "30d momentum":
      return "de coin bouwt al een maand een positieve trend op, geen eendagsvlieg";
    case "Relatief volume (vol/mcap)":
      return "het handelsvolume is relatief hoog t.o.v. de market cap, wat op echte interesse wijst";
    case "Liquiditeit / Binance-listing":
      return "de listing en liquiditeit maken in- en uitstappen makkelijker";
    case "Trendkwaliteit":
      return "de trend is consistent over meerdere tijdvensters, niet alleen een piek";
    case "Narrative/categorie-bonus":
      return `de categorie (${input.category}) trekt momenteel relatief veel aandacht`;
    default:
      return "dit onderdeel scoort relatief sterk";
  }
}

function positivePhrase(label: string): string {
  const map: Record<string, string> = {
    "7d momentum": "Sterk 7-daags momentum",
    "30d momentum": "Positieve trend over 30 dagen",
    "Relatief volume (vol/mcap)": "Hoog handelsvolume t.o.v. market cap",
    "Liquiditeit / Binance-listing": "Goede liquiditeit / Binance-notering",
    "Trendkwaliteit": "Consistente trend, geen eenmalige piek",
    "Narrative/categorie-bonus": "Populaire sector/categorie op dit moment",
  };
  return map[label] ?? label;
}

function negativePhrase(label: string): string {
  const map: Record<string, string> = {
    "7d momentum": "Zwak of negatief 7-daags momentum",
    "30d momentum": "Weinig steun vanuit de 30-dagen trend",
    "Relatief volume (vol/mcap)": "Relatief laag handelsvolume t.o.v. market cap",
    "Liquiditeit / Binance-listing": "Beperkte liquiditeit / geen zekere Binance-notering",
    "Trendkwaliteit": "Trend lijkt vooral op een korte piek",
    "Narrative/categorie-bonus": "Categorie staat momenteel niet in de belangstelling",
  };
  return map[label] ?? label;
}
