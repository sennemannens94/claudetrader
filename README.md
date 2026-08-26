# Crypto Radar

Een persoonlijke crypto-commandocentrale: volgt grote en kleinere (maar wel op Binance
genoteerde) coins, legt in gewoon Nederlands uit waarom een coin opvalt, en stuurt
pushmeldingen naar je telefoon via Telegram (en optioneel ntfy.sh) met een directe link om de
trade op Binance te openen.

> **Geen financieel advies.** Crypto en daytraden zijn hoog risico — je kunt (meer dan) je
> inleg verliezen. Deze app plaatst **nooit** zelf orders. Alle "trade openen"-knoppen linken
> alleen naar Binance; jij neemt zelf de beslissing.

## Wat zit erin

- **Dashboard** — marktstatus (BTC-prijs, dominantie, marktkap, BTC-led vs. rotatie), top 5
  swing-aanbevelingen, top 3 daytrade-setups, laatste alerts.
- **Aanbevelingen** — elke coin met score, risico, categorie, pluspunten/minpunten en een
  uitleg in gewoon Nederlands waarom hij (niet) interessant is.
- **Daytrade** — alleen setups met DaytradeScore ≥ 72 én R/R ≥ 1.8, met entry/SL/TP1/TP2 en
  een "wanneer NIET nemen"-sectie. Actieve posities worden bijgehouden met live PnL.
- **Alerts** — geschiedenis van alle meldingen, cooldown-regels, testknop.
- **Watchlist** — handmatig coins toevoegen + automatisch gevonden kleinere coins met potentie.
- **Instellingen** — Telegram/ntfy, scan-intervallen, market-cap-filters, risk appetite.

## 1. Installeren

Vereist: [Node.js 18+](https://nodejs.org) (LTS aanbevolen) en npm.

```bash
npm install
```

Kopieer daarna het env-bestand:

```bash
cp .env.example .env
```

(Op Windows zonder `cp`: kopieer `.env.example` handmatig naar `.env` in Verkenner, of gebruik
`copy .env.example .env` in `cmd`/PowerShell.)

## 2. Telegram-bot maken (BotFather)

1. Open Telegram en zoek naar **@BotFather**.
2. Stuur `/newbot` en volg de stappen (kies een naam en een gebruikersnaam die op `bot` eindigt).
3. BotFather geeft je een **bot token** terug, bijvoorbeeld `123456789:AAExampleTokenHere`.
   Zet die in `.env` bij `TELEGRAM_BOT_TOKEN`.

## 3. Je chat id vinden

1. Start een gesprek met je nieuwe bot in Telegram (zoek 'm op en druk op **Start**).
2. Stuur een willekeurig bericht naar de bot.
3. Open in je browser: `https://api.telegram.org/bot<JOUW_TOKEN>/getUpdates`
4. Zoek in de JSON-response naar `"chat":{"id":123456789,...}` — dat getal is je chat id.
5. Zet dat in `.env` bij `TELEGRAM_CHAT_ID`.

Alternatief: stuur een bericht naar **@userinfobot** op Telegram, die geeft je chat id direct
terug.

### Optioneel: ntfy.sh als extra kanaal

Geen account nodig. Verzin een unieke topic-naam (bijv. `mijn-crypto-radar-a1b2c3`) en zet die
in `.env` bij `NTFY_TOPIC`. Installeer de [ntfy-app](https://ntfy.sh/) op je telefoon en
abonneer je op datzelfde topic.

## 4. Starten

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Bij het opstarten van de server starten
automatisch de achtergrond-scans (swing elke 5 min, daytrade elke 60 sec, exit-check elke 30
sec — instelbaar via `.env` of de Instellingen-pagina). Als CoinGecko/Binance tijdelijk
rate-limited zijn, valt de app terug op ingebouwde demo-data met een duidelijke "demo data"
badge, zodat de UI nooit leeg is.

Wil je de achtergrondjobs uitschakelen (bijv. tijdens ontwikkelen)? Zet
`ENABLE_BACKGROUND_JOBS=false` in `.env`.

## 5. Eerste scan

De eerste swing-scan draait automatisch bij het opstarten van de server. Je kunt ook altijd
handmatig een volledige scan (swing + daytrade + exits) triggeren via de knop **"Draai scan nu
handmatig"** op de Instellingen-pagina, of met:

```bash
curl -X POST http://localhost:3000/api/scan
```

## 6. Testmelding naar je telefoon

Ga naar **Instellingen** of **Alerts** en klik op **"Stuur testmelding"**. Als Telegram en/of
ntfy correct zijn ingesteld, krijg je binnen enkele seconden een bericht met een knop die
doorlinkt naar Binance.

## Architectuur (kort)

- **Next.js 14 App Router + TypeScript + Tailwind** — frontend en API-routes in één project.
- **better-sqlite3** — lokale database (`data/crypto-radar.db`), geen losse server nodig.
- **node-cron** via `instrumentation.ts` — start de achtergrondscans bij het opstarten van de
  Next.js-server (geen los proces nodig).
- **Data**: CoinGecko public API (`/coins/markets`, `/global`) voor fundamentals, Binance
  public REST (`/exchangeInfo`, `/ticker/24hr`, `/klines`) voor listings en prijsdata. Beide
  gratis, geen API-key nodig.
- **Scoring**: `lib/scoring.ts` (SwingScore, transparant per onderdeel) en `lib/daytrade.ts`
  (DaytradeScore + ATR-gebaseerde SL/TP, alleen getoond bij score ≥ 72 en R/R ≥ 1.8).
- **Uitleg**: `lib/explain.ts` genereert de Nederlandse uitleg puur uit de scoreonderdelen —
  geen marketingtaal, geen externe AI-call nodig.
- **Meldingen**: `lib/notify.ts` regelt Telegram/ntfy, cooldowns (6u per swing-pick, 2u per
  daytrade-pair) en het dagmaximum van 8 niet-exit alerts.

### Coin-universums

- **Large/reliable**: top CoinGecko-coins met market cap ≥ instelbaar minimum (standaard
  $500mln) en 24u-volume ≥ $15mln, zonder stablecoins.
- **Smaller but listed**: coins die op Binance spot staan, market cap tussen $50mln en een
  instelbaar maximum (standaard $1,5mld), Binance-quote-volume ≥ $5mln. Binance-symbolen die
  niet in de CoinGecko top-lijst voorkomen worden alsnog getoond, met een lagere
  confidence-indicatie.

## Tests

```bash
npm test
```

Unit tests voor de SwingScore-berekening (inclusief strafpunten), de DaytradeScore/R:R-logica,
en de alert-cooldown/dagmaximum-regels.

## Belangrijke beperkingen (bewust)

- Geen trading-API — de app kan en zal nooit zelf orders plaatsen. Alle Binance-knoppen openen
  een gewone `https://www.binance.com/...`-link.
- Scoring is een heuristiek op basis van publieke marktdata, geen garantie en geen
  professioneel advies.
- Categorie-mapping (AI/DeFi/L1/etc.) gebeurt via een lichte, handmatige lijst i.p.v. een
  aparte CoinGecko-call per coin (om rate limits te sparen) — kan dus af en toe "overig" tonen
  voor een coin die eigenlijk wel in een categorie past.
