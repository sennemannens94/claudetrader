import { db, newId } from "./db";
import { getSettings } from "./settings";
import { logError } from "./logger";

export type AlertType =
  | "SWING_PICK"
  | "DAYTRADE_SETUP"
  | "SELL_TP1"
  | "SELL_TP2"
  | "SELL_STOP"
  | "THESIS_BROKEN"
  | "TEST";

const EXIT_TYPES: AlertType[] = ["SELL_TP1", "SELL_TP2", "SELL_STOP", "THESIS_BROKEN", "TEST"];

const COOLDOWN_MS: Record<AlertType, number> = {
  SWING_PICK: 6 * 60 * 60 * 1000,
  DAYTRADE_SETUP: 2 * 60 * 60 * 1000,
  SELL_TP1: 0,
  SELL_TP2: 0,
  SELL_STOP: 0,
  THESIS_BROKEN: 0,
  TEST: 0,
};

const MAX_ALERTS_PER_DAY = 8;

export interface AlertPayload {
  type: AlertType;
  refSymbol: string;
  title: string;
  reasonShort: string;
  price: number;
  entry?: number;
  stopLoss?: number;
  takeProfit1?: number;
  takeProfit2?: number;
  sellAdvice?: string;
  binanceUrl: string;
  detailUrl?: string;
  /** Extra context voor de paper-trade-engine (niet gebruikt door sendAlert zelf). */
  category?: string;
  score?: number;
  /** Hoe presteerden vergelijkbare signalen tot nu toe écht, op basis van gesloten paper-trades. */
  historicalConfidence?: { sampleSize: number; winRatePct: number | null; sufficientData: boolean };
  /** Gematchte nieuwsheadlines (lib/news.ts) — alleen de meest recente wordt in het bericht getoond. */
  news?: { title: string; source: string }[];
}

function isOnCooldown(type: AlertType, refSymbol: string): boolean {
  const window = COOLDOWN_MS[type];
  if (window === 0) return false;
  const row = db
    .prepare(
      `SELECT created_at FROM alert WHERE type = ? AND ref_symbol = ? ORDER BY created_at DESC LIMIT 1`
    )
    .get(type, refSymbol) as { created_at: string } | undefined;
  if (!row) return false;
  return Date.now() - new Date(row.created_at).getTime() < window;
}

function dailyNonExitCount(): number {
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const placeholders = EXIT_TYPES.map(() => "?").join(",");
  const row = db
    .prepare(
      `SELECT COUNT(*) as cnt FROM alert WHERE created_at >= ? AND type NOT IN (${placeholders})`
    )
    .get(since, ...EXIT_TYPES) as { cnt: number };
  return row.cnt;
}

// Platte tekst i.p.v. Markdown: coin-symbolen en Binance-URL's bevatten vaak underscores
// (bv. BTC_USDT), en Telegram's Markdown-parser gooit dan een 400 "can't parse entities" -
// dat deed elke melding tot nu toe stil falen. Plain text is robuust voor elke coinnaam/URL.
function formatMessage(payload: AlertPayload): string {
  const lines: string[] = [];
  lines.push(payload.title.toUpperCase());
  lines.push(payload.reasonShort);
  lines.push(`Prijs nu: $${payload.price}`);
  if (payload.entry !== undefined) lines.push(`Entry: $${payload.entry}`);
  if (payload.stopLoss !== undefined) lines.push(`Stop-loss: $${payload.stopLoss}`);
  if (payload.takeProfit1 !== undefined) lines.push(`TP1: $${payload.takeProfit1}`);
  if (payload.takeProfit2 !== undefined) lines.push(`TP2: $${payload.takeProfit2}`);
  if (payload.sellAdvice) lines.push(`Actie: ${payload.sellAdvice}`);
  const hc = payload.historicalConfidence;
  if (hc && hc.sufficientData) {
    lines.push(`Historische winrate dit type signaal: ${Math.round(hc.winRatePct!)}% (${hc.sampleSize} trades)`);
  } else if (hc && hc.sampleSize >= 3) {
    lines.push(`Nog te weinig paper-trade-historie voor een betrouwbare winrate (${hc.sampleSize} trades).`);
  }
  if (payload.news && payload.news.length > 0) {
    lines.push(`In het nieuws: "${payload.news[0].title}" (${payload.news[0].source})`);
  }
  lines.push(`Trade openen: ${payload.binanceUrl}`);
  if (payload.detailUrl) lines.push(`Details: ${payload.detailUrl}`);
  lines.push("");
  lines.push("Geen financieel advies. De app plaatst geen orders.");
  return lines.join("\n");
}

// Telegram weigert het HELE bericht (niet alleen de knop) als een inline-keyboard-URL niet
// publiek resolvbaar is — "localhost" wordt afgewezen met "Wrong HTTP URL". Zolang APP_URL nog
// niet naar een echte publieke deployment wijst, laten we de "Bekijk in app"-knop dus gewoon weg
// i.p.v. dat elk swing-pick/daytrade-signaal stilzwijgend faalt op Telegram.
function isPubliclyReachable(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname !== "localhost" && hostname !== "127.0.0.1" && hostname !== "0.0.0.0";
  } catch {
    return false;
  }
}

async function sendTelegram(token: string, chatId: string, text: string, binanceUrl: string, detailUrl?: string) {
  const inlineKeyboard: { text: string; url: string }[][] = [[{ text: "Trade openen op Binance", url: binanceUrl }]];
  if (detailUrl && isPubliclyReachable(detailUrl)) inlineKeyboard.push([{ text: "Bekijk in app", url: detailUrl }]);

  const res = await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text,
      disable_web_page_preview: true,
      reply_markup: { inline_keyboard: inlineKeyboard },
    }),
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Telegram-melding mislukt: ${res.status} ${body}`);
  }
}

async function sendNtfy(topic: string, title: string, text: string, binanceUrl: string) {
  const res = await fetch(`https://ntfy.sh/${encodeURIComponent(topic)}`, {
    method: "POST",
    headers: {
      Title: title,
      "Content-Type": "text/plain; charset=utf-8",
      Actions: `view, Open Binance, ${binanceUrl}`,
    },
    body: text,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`ntfy-melding mislukt: ${res.status} ${body}`);
  }
}

export interface SendAlertResult {
  sent: boolean;
  reason?: string;
  alertId?: string;
  /** Gezet als het overall wel "sent" is, maar één van de geconfigureerde kanalen alsnog faalde. */
  partialFailure?: string;
}

/** Stuurt een alert met respect voor cooldowns en het dagelijkse maximum. Exit-alerts negeren het dagmaximum. */
export async function sendAlert(payload: AlertPayload): Promise<SendAlertResult> {
  if (isOnCooldown(payload.type, payload.refSymbol)) {
    return { sent: false, reason: "cooldown actief voor deze coin/type" };
  }

  const isExit = EXIT_TYPES.includes(payload.type);
  if (!isExit && dailyNonExitCount() >= MAX_ALERTS_PER_DAY) {
    return { sent: false, reason: "dagelijks maximum van 8 alerts bereikt (exits gaan nog wel door)" };
  }

  const settings = getSettings();
  const text = formatMessage(payload);
  let sentTelegram = false;
  let sentNtfy = false;
  const errors: string[] = [];

  if (settings.telegram_bot_token && settings.telegram_chat_id) {
    try {
      await sendTelegram(settings.telegram_bot_token, settings.telegram_chat_id, text, payload.binanceUrl, payload.detailUrl);
      sentTelegram = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`Telegram: ${message}`);
      logError(`notify:telegram (${payload.type}/${payload.refSymbol})`, err);
    }
  }

  if (settings.ntfy_topic) {
    try {
      await sendNtfy(settings.ntfy_topic, payload.title, text, payload.binanceUrl);
      sentNtfy = true;
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      errors.push(`ntfy: ${message}`);
      logError(`notify:ntfy (${payload.type}/${payload.refSymbol})`, err);
    }
  }

  const id = newId("alert");
  db.prepare(
    `INSERT INTO alert (id, type, ref_symbol, message, price, meta, sent_telegram, sent_ntfy, created_at)
     VALUES (@id, @type, @refSymbol, @message, @price, @meta, @sentTelegram, @sentNtfy, @createdAt)`
  ).run({
    id,
    type: payload.type,
    refSymbol: payload.refSymbol,
    message: text,
    price: payload.price,
    meta: JSON.stringify(payload),
    sentTelegram: sentTelegram ? 1 : 0,
    sentNtfy: sentNtfy ? 1 : 0,
    createdAt: new Date().toISOString(),
  });

  if (!sentTelegram && !sentNtfy) {
    return {
      sent: false,
      alertId: id,
      reason:
        errors.length > 0
          ? `geen kanaal geconfigureerd of alle verzendingen mislukt: ${errors.join("; ")}`
          : "geen Telegram of ntfy geconfigureerd in Instellingen",
    };
  }

  return {
    sent: true,
    alertId: id,
    partialFailure: errors.length > 0 ? errors.join("; ") : undefined,
  };
}

/**
 * Stuurt een informationeel vervolgbericht (bv. "Paper trade geopend/gesloten") naar de
 * geconfigureerde kanalen. Bewust ZONDER cooldown/dagmaximum/alert-tabel: dit is geen nieuw
 * handelssignaal maar een directe follow-up op een alert die de gates al is gepasseerd.
 * Faalt nooit hard — een mislukte follow-up mag de paper-engine niet blokkeren.
 */
export async function sendPaperTradeNotification(title: string, text: string, binanceUrl: string): Promise<void> {
  const settings = getSettings();
  if (settings.telegram_bot_token && settings.telegram_chat_id) {
    try {
      await sendTelegram(settings.telegram_bot_token, settings.telegram_chat_id, text, binanceUrl, undefined);
    } catch (err) {
      logError(`notify:telegram:paper (${title})`, err);
    }
  }
  if (settings.ntfy_topic) {
    try {
      await sendNtfy(settings.ntfy_topic, title, text, binanceUrl);
    } catch (err) {
      logError(`notify:ntfy:paper (${title})`, err);
    }
  }
}
