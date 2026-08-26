import { beforeEach, describe, expect, it } from "vitest";
import { db, newId } from "../lib/db";
import { updateSettings } from "../lib/settings";
import { sendAlertAndPaperTrade, resolveCandleHit } from "../lib/paperTrade";
import type { AlertPayload } from "../lib/notify";

beforeEach(() => {
  db.prepare(`DELETE FROM alert`).run();
  db.prepare(`DELETE FROM paper_fill`).run();
  db.prepare(`DELETE FROM paper_trade`).run();
  // Deterministisch: geen live-prijs-fetch nodig, en voorspelbare fees/slippage.
  updateSettings({
    paper_use_next_candle_close: false,
    paper_default_size_usd: 1000,
    paper_fees_bps: 10,
    paper_slippage_bps: 5,
    paper_max_open_trades: 15,
    paper_max_per_day: 20,
  });
});

function daytradePayload(overrides: Partial<AlertPayload> = {}): AlertPayload {
  return {
    type: "DAYTRADE_SETUP",
    refSymbol: "TESTUSDT",
    title: "Daytrade-setup: TESTUSDT",
    reasonShort: "Test-setup",
    price: 100,
    entry: 100,
    stopLoss: 95,
    takeProfit1: 105,
    takeProfit2: 110,
    binanceUrl: "https://www.binance.com/nl/trade/TEST_USDT?type=spot",
    ...overrides,
  };
}

function getPaperTrade(pair: string) {
  return db.prepare(`SELECT * FROM paper_trade WHERE pair = ?`).get(pair) as
    | {
        id: string;
        status: string;
        entry_price: number;
        stop_loss: number;
        remaining_fraction: number;
        breakeven_active: number;
        realized_pnl_usd: number;
        pnl_usd: number | null;
        close_price: number | null;
        skip_reason: string | null;
      }
    | undefined;
}

describe("sendAlertAndPaperTrade: alert -> paper open", () => {
  it("opent een paper-trade zodra een DAYTRADE_SETUP-alert de gates passeert", async () => {
    const result = await sendAlertAndPaperTrade(daytradePayload());
    expect(result.alertId).toBeDefined();

    const trade = getPaperTrade("TESTUSDT");
    expect(trade).toBeDefined();
    expect(trade!.status).toBe("open");
    expect(trade!.stop_loss).toBe(95);
  });

  it("slaat de paper-trade over (status skipped) als SL/TP ontbreken, i.p.v. nep-niveaus te verzinnen", async () => {
    await sendAlertAndPaperTrade(
      daytradePayload({ refSymbol: "NOSLUSDT", stopLoss: undefined, takeProfit1: undefined, takeProfit2: undefined })
    );
    const trade = getPaperTrade("NOSLUSDT");
    expect(trade?.status).toBe("skipped");
    expect(trade?.skip_reason).toBe("missing_sl_tp");
  });
});

describe("resolveCandleHit: worst-case SL vóór TP in dezelfde candle", () => {
  it("geeft 'sl' terug als low <= SL én high >= TP in dezelfde candle", () => {
    const outcome = resolveCandleHit({ high: 110, low: 90 }, { stopLoss: 95, targetPrice: 105 });
    expect(outcome).toBe("sl");
  });

  it("geeft 'tp' terug als alleen TP geraakt is", () => {
    const outcome = resolveCandleHit({ high: 110, low: 98 }, { stopLoss: 95, targetPrice: 105 });
    expect(outcome).toBe("tp");
  });

  it("geeft 'sl' terug als alleen SL geraakt is", () => {
    const outcome = resolveCandleHit({ high: 102, low: 90 }, { stopLoss: 95, targetPrice: 105 });
    expect(outcome).toBe("sl");
  });

  it("geeft null terug als geen van beide geraakt is", () => {
    const outcome = resolveCandleHit({ high: 102, low: 98 }, { stopLoss: 95, targetPrice: 105 });
    expect(outcome).toBeNull();
  });
});

describe("TP1 partial close + break-even", () => {
  it("sluit 50% op TP1, zet status op tp1_hit en activeert break-even", async () => {
    await sendAlertAndPaperTrade(daytradePayload({ refSymbol: "TP1USDT" }));
    const opened = getPaperTrade("TP1USDT")!;
    expect(opened.status).toBe("open");

    await sendAlertAndPaperTrade({
      type: "SELL_TP1",
      refSymbol: "TP1USDT",
      title: "TP1 geraakt: TP1USDT",
      reasonShort: "TP1 geraakt",
      price: 105,
      stopLoss: 95,
      takeProfit1: 105,
      takeProfit2: 110,
      binanceUrl: "https://www.binance.com/nl/trade/TP1_USDT?type=spot",
    });

    const trade = getPaperTrade("TP1USDT")!;
    expect(trade.status).toBe("tp1_hit");
    expect(trade.remaining_fraction).toBe(0.5);
    expect(trade.breakeven_active).toBe(1);
    // Realized PnL bevat nu: -entry fee + winst op de 50% die op TP1 sloot
    expect(trade.realized_pnl_usd).toBeGreaterThan(0);
  });
});

describe("Geen dubbele open positie op dezelfde pair+source", () => {
  it("markeert een tweede signaal voor een al-open pair als skipped (duplicate_open)", async () => {
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO paper_trade
        (id, alert_id, source, pair, side, status, entry_price, stop_loss, take_profit_1, take_profit_2,
         size_quote_usd, fees_bps, slippage_bps, remaining_fraction, opened_at, created_at, updated_at)
       VALUES (@id, NULL, 'daytrade', 'DUPEUSDT', 'long', 'open', 100, 95, 105, 110, 1000, 10, 5, 1, @now, @now, @now)`
    ).run({ id: newId("paper"), now });

    await sendAlertAndPaperTrade(daytradePayload({ refSymbol: "DUPEUSDT" }));

    const rows = db.prepare(`SELECT status, skip_reason FROM paper_trade WHERE pair = 'DUPEUSDT' ORDER BY created_at`).all() as {
      status: string;
      skip_reason: string | null;
    }[];
    expect(rows).toHaveLength(2);
    expect(rows[0].status).toBe("open"); // de origineel geseede open trade blijft ongewijzigd
    expect(rows[1].status).toBe("skipped");
    expect(rows[1].skip_reason).toBe("duplicate_open");
  });
});

describe("Fees en slippage worden verrekend", () => {
  it("trekt entry-fee, exit-fee en slippage af van de bruto winst bij een volledige sluiting", async () => {
    await sendAlertAndPaperTrade(daytradePayload({ refSymbol: "FEEUSDT", price: 100, stopLoss: 95, takeProfit1: 105, takeProfit2: 110 }));
    const opened = getPaperTrade("FEEUSDT")!;

    // Slippage maakt de entry duurder dan de signaalprijs
    expect(opened.entry_price).toBeGreaterThan(100);

    await sendAlertAndPaperTrade({
      type: "SELL_TP2",
      refSymbol: "FEEUSDT",
      title: "TP2 geraakt: FEEUSDT",
      reasonShort: "TP2 geraakt",
      price: 110,
      stopLoss: 95,
      takeProfit1: 105,
      takeProfit2: 110,
      binanceUrl: "https://www.binance.com/nl/trade/FEE_USDT?type=spot",
    });

    const closed = getPaperTrade("FEEUSDT")!;
    expect(closed.status).toBe("closed_tp");
    expect(closed.close_price).toBeLessThan(110); // slippage maakt de exit-fill goedkoper
    // Bruto (zonder fees/slippage) zou dit $100 winst zijn op $1000 bij 100 -> 110; met fees/slippage moet dit lager liggen
    expect(closed.pnl_usd).toBeLessThan(100);
    expect(closed.pnl_usd).toBeGreaterThan(90);
  });
});
