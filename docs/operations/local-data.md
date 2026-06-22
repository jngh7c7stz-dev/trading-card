# Local Data Operations

This app keeps the authoritative database and local artifacts under one data
directory. By default on macOS it is:

```bash
~/Library/Application Support/TradingCard
```

Set `TRADING_CARD_DATA_DIR` to use another directory:

```bash
export TRADING_CARD_DATA_DIR="$HOME/TradingCardData"
```

## On-Demand Backup

Create an online SQLite backup while WAL mode is active:

```bash
npm run db:migrate
npm run backup
```

The command prints the backup path, the integrity result, and the verification
report path. The backup file is stored under `backups/`.

## Integrity Check

Run SQLite integrity checks against the active database:

```bash
npm run db:migrate
npm run db:integrity
```

The command exits non-zero if SQLite reports anything other than `ok`.

## Export

Create a versioned JSON and CSV export:

```bash
npm run db:migrate
npm run export
```

Exports are written under `exports/`. Each export contains `manifest.json`, one
JSON file per table, CSV files for cards, trades, account snapshots, and
conditions, plus an `attachments/` copy when attachments exist.

## Restore Drill

Verify a backup without touching production data:

```bash
npm exec tsx scripts/verify-restore.ts "/path/to/trading-card-backup.sqlite"
```

Start the app against a temporary restored copy:

```bash
mkdir -p /tmp/trading-card-restore
cp "/path/to/trading-card-backup.sqlite" /tmp/trading-card-restore/trading-card.sqlite
TRADING_CARD_DATA_DIR=/tmp/trading-card-restore npm run dev
```

Open `http://127.0.0.1:3000` and inspect cards, history, and dashboard values.
Only replace the production data directory after the restore copy has passed
integrity checks and visual inspection.
