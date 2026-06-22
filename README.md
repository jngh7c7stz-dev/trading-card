# Trading Card

Mac-local trading-card journal for recording thesis, confirmed trades,
conditions, account snapshots, history, export, and backup.

## Run Locally

```bash
npm install
cp .env.example .env.local
npm run db:migrate
npm run dev
```

The server binds to `127.0.0.1`. Open:

```text
http://127.0.0.1:3000
```

## Data Directory

By default the app stores data under:

```text
~/Library/Application Support/TradingCard
```

Set `TRADING_CARD_DATA_DIR` to choose another local directory:

```bash
export TRADING_CARD_DATA_DIR="$HOME/TradingCardData"
```

Durable backup, export, integrity check, and restore instructions live in
[docs/operations/local-data.md](docs/operations/local-data.md).

## Useful Commands

```bash
npm test
npm run lint
npm run typecheck
npm run build
npm run test:e2e
npm run backup
npm run db:integrity
npm run export
```

Before the first E2E run on a new machine:

```bash
npx playwright install chromium
```

On a machine where Playwright browser download is unavailable but a Chromium
browser is already installed, set:

```bash
PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH="/path/to/chrome-or-edge" npm run test:e2e
```
