import { beforeEach, describe, expect, it } from "vitest";
import { sendAlert } from "../lib/notify";
import { db } from "../lib/db";

beforeEach(() => {
  db.prepare(`DELETE FROM alert`).run();
});

function basePayload(overrides: Partial<Parameters<typeof sendAlert>[0]> = {}) {
  return {
    type: "SWING_PICK" as const,
    refSymbol: "ABC",
    title: "Test",
    reasonShort: "Testreden",
    price: 1.23,
    binanceUrl: "https://www.binance.com/nl/trade/ABC_USDT?type=spot",
    ...overrides,
  };
}

describe("sendAlert cooldown", () => {
  it("staat de eerste alert voor een coin+type toe", async () => {
    const result = await sendAlert(basePayload());
    expect(result.reason).not.toMatch(/cooldown/);
  });

  it("blokkeert een tweede alert voor dezelfde coin+type binnen de cooldown", async () => {
    await sendAlert(basePayload());
    const second = await sendAlert(basePayload());
    expect(second.sent).toBe(false);
    expect(second.reason).toMatch(/cooldown/);
  });

  it("blokkeert niet als het om een ander type of andere coin gaat", async () => {
    await sendAlert(basePayload({ refSymbol: "ABC", type: "SWING_PICK" }));
    const otherCoin = await sendAlert(basePayload({ refSymbol: "XYZ", type: "SWING_PICK" }));
    const otherType = await sendAlert(basePayload({ refSymbol: "ABC", type: "DAYTRADE_SETUP" }));
    expect(otherCoin.reason).not.toMatch(/cooldown/);
    expect(otherType.reason).not.toMatch(/cooldown/);
  });

  it("exit-alerts (bv. SELL_STOP) hebben geen cooldown", async () => {
    await sendAlert(basePayload({ type: "SELL_STOP", refSymbol: "ABC" }));
    const second = await sendAlert(basePayload({ type: "SELL_STOP", refSymbol: "ABC" }));
    expect(second.reason).not.toMatch(/cooldown/);
  });
});

describe("sendAlert dagelijks maximum", () => {
  it("blokkeert na 8 niet-exit alerts op één dag, maar laat exits nog wel door", async () => {
    for (let i = 0; i < 8; i++) {
      await sendAlert(basePayload({ refSymbol: `COIN${i}`, type: "SWING_PICK" }));
    }
    const ninth = await sendAlert(basePayload({ refSymbol: "COIN9", type: "SWING_PICK" }));
    expect(ninth.sent).toBe(false);
    expect(ninth.reason).toMatch(/dagelijks maximum/);

    const exit = await sendAlert(basePayload({ refSymbol: "COIN9", type: "SELL_STOP" }));
    expect(exit.reason).not.toMatch(/dagelijks maximum/);
  });
});
