import { describe, expect, it } from "vitest";
import { computeSwingScore, computeRisk } from "../lib/scoring";

describe("computeSwingScore", () => {
  it("geeft een hoge score aan een coin met sterk, consistent momentum en Binance-listing", () => {
    const result = computeSwingScore({
      change24h: 3,
      change7d: 15,
      change30d: 35,
      volume24h: 200_000_000,
      marketCap: 1_000_000_000,
      isBinanceListed: true,
      category: "AI",
    });
    expect(result.score).toBeGreaterThan(70);
    expect(result.penalties).toHaveLength(0);
  });

  it("straft een coin die alleen een 24u-pump laat zien zonder 7d/30d steun", () => {
    const result = computeSwingScore({
      change24h: 12,
      change7d: 1,
      change30d: 0,
      volume24h: 50_000_000,
      marketCap: 500_000_000,
      isBinanceListed: true,
      category: "overig",
    });
    expect(result.penalties.some((p) => p.label.includes("24u-pump"))).toBe(true);
  });

  it("straft een extreme candle zonder volume-followthrough", () => {
    const result = computeSwingScore({
      change24h: 25,
      change7d: 20,
      change30d: 10,
      volume24h: 5_000_000, // laag t.o.v. market cap
      marketCap: 500_000_000,
      isBinanceListed: true,
      category: "overig",
    });
    expect(result.penalties.some((p) => p.label.includes("Extreme"))).toBe(true);
  });

  it("straft tiny caps voor onbekend unlock/dilutie-risico", () => {
    const result = computeSwingScore({
      change24h: 2,
      change7d: 5,
      change30d: 8,
      volume24h: 10_000_000,
      marketCap: 80_000_000,
      isBinanceListed: true,
      category: "overig",
    });
    expect(result.penalties.some((p) => p.label.includes("Tiny cap"))).toBe(true);
  });

  it("clamped de score altijd tussen 0 en 100", () => {
    const low = computeSwingScore({
      change24h: -40,
      change7d: -50,
      change30d: -60,
      volume24h: 1_000_000,
      marketCap: 50_000_000,
      isBinanceListed: false,
      category: "overig",
    });
    expect(low.score).toBeGreaterThanOrEqual(0);
    expect(low.score).toBeLessThanOrEqual(100);
  });
});

describe("computeRisk", () => {
  it("classificeert grote, liquide coins als laag risico", () => {
    expect(
      computeRisk({ marketCap: 10_000_000_000, volume24h: 100_000_000, isBinanceListed: true })
    ).toBe("laag");
  });

  it("classificeert kleine coins als hoog risico", () => {
    expect(
      computeRisk({ marketCap: 100_000_000, volume24h: 2_000_000, isBinanceListed: false })
    ).toBe("hoog");
  });
});
