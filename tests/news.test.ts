import { describe, expect, it } from "vitest";
import { matchHeadlinesToCoin } from "../lib/news";
import type { NewsHeadline } from "../lib/news";

function headline(overrides: Partial<NewsHeadline>): NewsHeadline {
  return {
    title: "",
    url: "https://example.com/article",
    source: "CoinDesk",
    publishedAt: new Date().toISOString(),
    description: "",
    ...overrides,
  };
}

describe("matchHeadlinesToCoin", () => {
  it("matcht op coinnaam in de titel, case-insensitive", () => {
    const headlines = [headline({ title: "Uniswap Foundation announces new incentive program" })];
    const result = matchHeadlinesToCoin(headlines, "Uniswap", "UNI");
    expect(result).toHaveLength(1);
  });

  it("matcht op coinnaam in de description als die niet in de titel staat", () => {
    const headlines = [
      headline({ title: "DeFi trading volume surges", description: "Led by gains in Uniswap and Curve" }),
    ];
    const result = matchHeadlinesToCoin(headlines, "Uniswap", "UNI");
    expect(result).toHaveLength(1);
  });

  it("matcht op een ticker van 3+ tekens als los hoofdletter-woord in de titel", () => {
    const headlines = [headline({ title: "Robinhood Chain revenue sends ARB soaring" })];
    const result = matchHeadlinesToCoin(headlines, "Arbitrum", "ARB");
    expect(result).toHaveLength(1);
  });

  it("matcht NIET op een kleine-letter voorkomen van de ticker (voorkomt valse treffers met gewone woorden)", () => {
    const headlines = [headline({ title: "Traders arb the price difference between exchanges" })];
    const result = matchHeadlinesToCoin(headlines, "Arbitrum", "ARB");
    expect(result).toHaveLength(0);
  });

  it("matcht NIET op tickers korter dan 3 tekens (te veel valse treffers met gewone woorden)", () => {
    const headlines = [headline({ title: "SC price surges after mainnet launch" })];
    const result = matchHeadlinesToCoin(headlines, "SomeCoin", "SC");
    expect(result).toHaveLength(0);
  });

  it("matcht wél op een geldige 3-letter ticker als los hoofdletter-woord", () => {
    const headlines = [headline({ title: "ONE surges 12% after partnership announcement" })];
    const result = matchHeadlinesToCoin(headlines, "Harmony", "ONE");
    expect(result).toHaveLength(1);
  });

  it("matcht niets voor een ongerelateerde headline", () => {
    const headlines = [headline({ title: "SEC proposes new transfer agent rules" })];
    const result = matchHeadlinesToCoin(headlines, "Uniswap", "UNI");
    expect(result).toHaveLength(0);
  });

  it("sorteert nieuwste eerst en beperkt tot maxItems", () => {
    const headlines = [
      headline({ title: "Uniswap news old", publishedAt: "2026-01-01T00:00:00.000Z" }),
      headline({ title: "Uniswap news new", publishedAt: "2026-06-01T00:00:00.000Z" }),
      headline({ title: "Uniswap news newest", publishedAt: "2026-08-01T00:00:00.000Z" }),
    ];
    const result = matchHeadlinesToCoin(headlines, "Uniswap", "UNI", 2);
    expect(result).toHaveLength(2);
    expect(result[0].title).toBe("Uniswap news newest");
    expect(result[1].title).toBe("Uniswap news new");
  });
});
