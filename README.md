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
- **Paper Lab** — elke Telegram-alert wordt automatisch een gesimuleerde ("paper") trade, zodat
  je kunt zien hoe signalen écht gepresteerd zouden hebben — inclusief de signalen die je niet
  live nam. Zie [Paper Lab](#paper-lab-simulatie-geen-live-trading) hieronder.
- **Backtest** — speelt de daytrade-heuristiek af tegen historische Binance-candles (standaard de
  laatste 14 dagen, max. 30) op de meest liquide pairs: welke setups waren er geweest, en hoe
  hadden die écht gepresteerd? Zelfde trade-simulatie als Paper Lab (`lib/tradeSimulation.ts`),
  maar dan in één keer doorgerekend i.p.v. live afgewacht.
- **Alerts** — geschiedenis van alle meldingen, cooldown-regels, testknop.
- **Watchlist** — handmatig coins toevoegen + automatisch gevonden kleinere coins met potentie.
- **Instellingen** — Telegram/ntfy, scan-intervallen, market-cap-filters, risk appetite,
  Paper Lab-parameters (inzet, fees, slippage, limieten).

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

## 7. Altijd aan: deployen naar Railway

Met `npm run dev` op je eigen pc werkt alles alleen zolang die pc en dat terminalvenster aan
staan. Voor 24/7 scans en meldingen zonder dat je eigen pc aan hoeft te staan, kun je de app
gratis/goedkoop hosten op [Railway](https://railway.app) — geen Linux/SSH-kennis nodig, bijna
alles gaat via klikken in hun dashboard.

**Wat je zelf moet doen** (dit kan niemand anders voor je doen, ook een AI niet — accounts
aanmaken en betaalgegevens invullen doe je altijd zelf):

1. **GitHub-account** (gratis, als je die nog niet hebt): [github.com](https://github.com) →
   Sign up. Maak daarna een nieuwe, **lege** repository aan (geen README/`.gitignore`
   aanvinken tijdens het aanmaken) en geef die een naam, bijv. `crypto-radar`.
2. Geef mij de repository-URL (iets als `https://github.com/jouwnaam/crypto-radar.git`) — dan
   push ik de code ernaartoe.
3. **Railway-account**: ga naar [railway.app](https://railway.app) → Login → "Login with
   GitHub" (makkelijkst, één klik, geen apart wachtwoord).
4. **Nieuw project**: "New Project" → "Deploy from GitHub repo" → kies je `crypto-radar`-repo.
   Railway herkent automatisch dat het een Node.js/Next.js-project is.
5. **Volume toevoegen** (zodat je database een herstart/redeploy overleeft): open je service →
   tab **Volumes** → "New Volume" → mount path `/data`.
6. **Environment variables** instellen (tab **Variables**, "Raw Editor" is het snelst — plak dit
   en pas de waarden aan):
   ```
   DATABASE_FILE=/data/crypto-radar.db
   ENABLE_BACKGROUND_JOBS=true
   APP_BASIC_AUTH_USER=jouw-gebruikersnaam
   APP_BASIC_AUTH_PASSWORD=verzin-een-sterk-wachtwoord
   TELEGRAM_BOT_TOKEN=
   TELEGRAM_CHAT_ID=
   NTFY_TOPIC=
   ```
   `APP_BASIC_AUTH_USER`/`_PASSWORD` zijn belangrijk: zonder die twee is je dashboard (met je
   Telegram-token en trading-signalen) voor **iedereen met de link** zichtbaar, want de app
   krijgt straks een publieke URL. Telegram-gegevens mag je hier leeg laten en later gewoon via
   de Instellingen-pagina in de app zelf invullen.
7. Railway bouwt en start de app automatisch. Ga naar **Settings** → **Networking** → "Generate
   Domain" om een publieke `*.up.railway.app`-URL te krijgen.
8. Zet die URL als waarde van `APP_URL` in de Variables-tab (zodat Telegram-berichten naar de
   juiste "bekijk in app"-link linken), en wacht op de automatische redeploy.
9. Open de URL, log in met je basic-auth gebruikersnaam/wachtwoord, en vul (als je dat nog niet
   als variabele deed) je Telegram-gegevens in bij **Instellingen**.

**Kosten**: Railway's Hobby-plan werkt met een klein maandelijks gebruikstegoed (rond de $5); een
app zo klein als deze (één lichte Node-server, sqlite, geen zware taken) blijft daar ruim
onder. Check zelf de actuele prijzen op railway.app/pricing voor de laatste stand.

**Updates uitrollen**: zodra de GitHub-repo gekoppeld is, deploy Railway automatisch opnieuw bij
elke `git push` naar je main-branch.

## Paper Lab (simulatie, geen live trading)

Paper Lab bootst na wat er zou zijn gebeurd als je élk signaal van de app als trade had genomen
— puur op basis van publieke prijzen, zonder ooit een echte order te plaatsen en zonder
API-keys met handelsrechten.

**Hoe het werkt:**

1. Elke keer dat de app een Telegram/ntfy-alert stuurt (swing-pick, daytrade-setup, of een
   exit zoals TP1/TP2/stop/thesis-kapot), loopt dat via `sendAlertAndPaperTrade()`
   (`lib/paperTrade.ts`). Die functie stuurt éérst de echte melding, en registreert daarna
   altijd een paper-trade-actie — openen, updaten, of overslaan met reden.
2. **Openen** (swing-pick / daytrade-setup): de paper-trade vult tegen de actuele live prijs
   (instelbaar, staat voor "volgende candle"-benadering), met slippage en fees verrekend.
   Ontbreken SL/TP (kan gebeuren bij oudere data)? Dan wordt er nooit een nep-niveau verzonnen
   — de trade krijgt status `skipped` met reden `missing_sl_tp`.
3. **Beheren**: een aparte achtergrondjob (`jobs/scan-paper.ts`, elke 45s) checkt alle open
   paper-trades tegen recente candle-highs/lows. Raakt een candle zowel de SL als de TP, dan
   wint de SL altijd (worst-case-aanname, staat letterlijk zo in de UI). TP1 sluit 50% en zet
   de stop naar break-even; TP2/stop/thesis-kapot/expire sluiten de rest.
4. **Sluiten via een echte exit-alert**: als je een setup ook live had genomen en de exit-scan
   stuurt een TP/stop-melding, wordt dezelfde paper-positie bijgewerkt — er wordt nooit een
   tweede, dubbele paper-trade geopend voor een pair die al loopt.
5. Elke actie stuurt een kort vervolgbericht naar Telegram/ntfy ("Paper trade geopend: ...",
   "Paper trade gesloten: WIN +1.9R / +$82 — Reden: TP2 geraakt").

**Anti-spam / limieten** (instelbaar bij Instellingen → Paper Lab): geen dubbele open positie op
dezelfde pair+bron, standaard max. 15 open paper-trades tegelijk, max. 20 nieuwe per dag. Zit je
aan een limiet? De échte Telegram-melding gaat gewoon door, alleen de paper-trade krijgt status
`skipped`.

**Feedback loop — trackrecord op elk signaal**: `lib/paperStats.ts`'s `getHistoricalConfidence()`
zoekt bij elke nieuwe aanbeveling/setup op hoe vergelijkbare signalen tot nu toe écht presteerden
(gesloten paper-trades, gebundeld op categorie voor swing en op score-drempel voor daytrade —
dezelfde bundeling als het Rapport-tabblad). Bij ≥ 8 gesloten trades in die bundel verschijnt een
"trackrecord: 67% winrate (9)"-badge op de Aanbevelingen/Daytrade-kaart én een regel in het
Telegram-bericht; bij minder wordt het cijfer nergens als betrouwbaar gepresenteerd. Dit
**annoteert** signalen, het **onderdrukt ze niet** — met nog maar een paar uur/dagen historie zou
automatisch filteren op ruis reageren, en een categorie onderdrukken zou hem ook de kans ontnemen
om ooit weer boven de drempel te komen (er komt dan immers geen nieuwe data meer bij). Zodra er
weken aan echte trades staan, is een instelbare drempel om alerts te onderdrukken een logische
volgende stap.

**Bestaande alerts alsnog verwerken**: klik op **"Backfill paper trades vanaf alerts"** op de
Paper Lab-pagina om alerts van vóór deze feature alsnog om te zetten in paper-trades (zonder
opnieuw Telegram/ntfy te versturen).

**Belangrijke beperking, bewust zo:** Paper Lab is een simulatie op basis van periodieke
candle-checks (geen echte streaming orderbook), dus fills wijken af van wat een echte order op
Binance zou doen door slippage, fees en het feit dat we op vaste intervallen pollen i.p.v.
tick-voor-tick. Zie het als een realistische benadering, geen exacte backtest.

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
de alert-cooldown/dagmaximum-regels, en de Paper Lab-engine (alert → paper-trade, worst-case
SL-vóór-TP in dezelfde candle, TP1-partial + break-even, geen dubbele open positie, fees/
slippage-verrekening).

## Belangrijke beperkingen (bewust)

- Geen trading-API — de app kan en zal nooit zelf orders plaatsen. Alle Binance-knoppen openen
  een gewone `https://www.binance.com/...`-link.
- Scoring is een heuristiek op basis van publieke marktdata, geen garantie en geen
  professioneel advies.
- Categorie-mapping (AI/DeFi/L1/etc.) gebeurt via een lichte, handmatige lijst i.p.v. een
  aparte CoinGecko-call per coin (om rate limits te sparen) — kan dus af en toe "overig" tonen
  voor een coin die eigenlijk wel in een categorie past.
