# Project Log

## 2026-06-22 Core Ledger MVP

Built the first local-first trading-card journal for personal stock review.

### Product Scope

- Local Next.js app bound to `127.0.0.1`.
- SQLite WAL database stored under `TRADING_CARD_DATA_DIR`.
- Manual card creation for stock ideas.
- Versioned thesis history with immutable prior logic.
- Confirmed trade entry for buy and sell records.
- Broker-account-level position accounting with moving weighted average cost.
- Automatic card archival after full exit, without deleting card history.
- Condition tracking with confirmed status separated from LLM-style suggestions.
- Account snapshots and an honest sparse dashboard.
- Historical card archive and per-card timeline.
- Export, online backup, restore verification, and integrity checks.
- End-to-end browser workflow covering create card, buy, sell, and archive.

### Important Design Decisions

- Treat user-confirmed data as authoritative; LLM output remains suggestion-only until confirmed.
- Preserve every logic version, event, trade, and audit row after a card is closed.
- Keep data local and portable for multi-year use.
- Use SQLite online backup rather than raw database file copies.
- Avoid fabricated chart points; dashboard values only show what is actually known.
- Record dates explicitly and derive exchange-local trade dates from the exchange timezone.

### Validation

Verified on 2026-06-22:

- `npm test` passed: 18 files, 90 tests.
- `npm run lint` passed.
- `npm run typecheck` passed.
- `npm run build` passed.
- `npm run test:e2e` passed with local Microsoft Edge via `PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH`.
- `npm run db:migrate` and `npm run db:integrity` passed against a clean temporary data directory.

### Follow-On Work

- LLM ingestion for chat-like trade entry and screenshot evidence.
- Market data dashboard with quotes, FX, and broker reconciliation.
- macOS operations hardening: LaunchAgent, scheduled backup, restore drills, and disk health warnings.
