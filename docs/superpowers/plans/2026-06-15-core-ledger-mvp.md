# Core Ledger MVP Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build the first working Mac-local version of the trading-card product with manual card creation, versioned logic, condition tracking, confirmed trades, weighted-average accounting, account snapshots, history, audit records, export, and backup.

**Architecture:** Run a single Next.js process bound to `127.0.0.1`. Keep authoritative data in SQLite and original attachments under one configurable local data directory. Put business rules in framework-independent TypeScript modules, access SQLite through focused repositories, and let Server Actions call application use cases.

**Tech Stack:** Node.js 24 LTS, Next.js 16 App Router, React 19, TypeScript, SQLite through `better-sqlite3`, Zod, Decimal.js, Vitest, Testing Library, Playwright, npm.

---

## Scope And Follow-On Plans

This plan deliberately produces a complete manual ledger before adding probabilistic ingestion or external services. The remaining MVP work is split into three later plans:

1. `llm-ingestion-mvp`: chat parsing, screenshot evidence, vision extraction, draft review, and confirmation.
2. `market-data-dashboard`: A/H/US quote adapter, FX history, broker-versus-system reconciliation, and richer charts.
3. `mac-operations-hardening`: macOS Keychain integration, LaunchAgent installation, scheduled backup, restore drills, and disk-health warnings.

The database boundaries in this plan already reserve evidence, draft, price, FX, and audit concepts so those plans do not need to replace the core model.

## File Map

Create these focused areas:

- `src/app/`: pages, layouts, and Server Actions only.
- `src/components/`: presentational UI with no database access.
- `src/domain/`: money, dates, accounting, and card invariants.
- `src/application/`: use cases that coordinate repositories and audit writes.
- `src/infrastructure/db/`: SQLite connection, migrations, and repositories.
- `src/infrastructure/storage/`: data-directory, export, backup, and integrity services.
- `src/test/`: database fixtures and shared test helpers.
- `tests/e2e/`: browser-level acceptance tests.

## Task 1: Scaffold The Local Web Application

**Files:**
- Create: `package.json`
- Create: `tsconfig.json`
- Create: `next.config.ts`
- Create: `vitest.config.ts`
- Create: `playwright.config.ts`
- Create: `src/app/layout.tsx`
- Create: `src/app/page.tsx`
- Create: `src/app/globals.css`
- Create: `src/app/page.test.tsx`
- Create: `.gitignore`
- Create: `.env.example`

- [ ] **Step 1: Write the failing home-page test**

```tsx
// src/app/page.test.tsx
import { render, screen } from "@testing-library/react";
import HomePage from "./page";

describe("HomePage", () => {
  it("identifies the product as a local trading journal", () => {
    render(<HomePage />);
    expect(
      screen.getByRole("heading", { name: "交易卡片" }),
    ).toBeInTheDocument();
    expect(screen.getByText("本地数据")).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Add the package and test configuration**

```json
{
  "name": "trading-card",
  "private": true,
  "engines": {
    "node": ">=24 <25"
  },
  "scripts": {
    "dev": "next dev --hostname 127.0.0.1",
    "build": "next build",
    "start": "next start --hostname 127.0.0.1",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "test": "vitest run",
    "test:watch": "vitest",
    "test:e2e": "playwright test",
    "db:migrate": "tsx scripts/migrate.ts",
    "db:integrity": "tsx scripts/check-integrity.ts",
    "backup": "tsx scripts/backup.ts",
    "export": "tsx scripts/export-data.ts"
  },
  "dependencies": {
    "better-sqlite3": "^12.0.0",
    "decimal.js": "^10.0.0",
    "next": "^16.0.0",
    "react": "^19.0.0",
    "react-dom": "^19.0.0",
    "zod": "^4.0.0"
  },
  "devDependencies": {
    "@playwright/test": "^1.50.0",
    "@testing-library/jest-dom": "^6.0.0",
    "@testing-library/react": "^16.0.0",
    "@types/better-sqlite3": "^7.0.0",
    "@types/node": "^24.0.0",
    "@types/react": "^19.0.0",
    "@types/react-dom": "^19.0.0",
    "@vitejs/plugin-react": "^5.0.0",
    "eslint": "^9.0.0",
    "eslint-config-next": "^16.0.0",
    "jsdom": "^26.0.0",
    "tsx": "^4.0.0",
    "typescript": "^5.9.0",
    "vite": "^7.0.0",
    "vitest": "^3.0.0"
  }
}
```

Configure Vitest with `jsdom`, `@vitejs/plugin-react`, the `@/` alias, and a setup file importing `@testing-library/jest-dom/vitest`. Configure Playwright to start `npm run dev` and use `http://127.0.0.1:3000`.

- [ ] **Step 3: Install dependencies and prove the test fails**

Run:

```bash
npm install
npm test -- src/app/page.test.tsx
```

Expected: FAIL because `src/app/page.tsx` does not exist.

- [ ] **Step 4: Add the minimal shell**

```tsx
// src/app/page.tsx
export default function HomePage() {
  return (
    <main>
      <p className="eyebrow">本地数据</p>
      <h1>交易卡片</h1>
      <p>记录交易事实，保留当时逻辑，持续复盘。</p>
    </main>
  );
}
```

`layout.tsx` must set `lang="zh-CN"` and import `globals.css`. Use native CSS variables and responsive layout; do not add a component framework.

- [ ] **Step 5: Verify the scaffold**

Run:

```bash
npm test -- src/app/page.test.tsx
npm run typecheck
npm run lint
```

Expected: all commands exit `0`.

- [ ] **Step 6: Commit**

```bash
git add package.json package-lock.json tsconfig.json next.config.ts vitest.config.ts playwright.config.ts src/app .gitignore .env.example
git commit -m "chore: scaffold local trading card app"
```

## Task 2: Establish The Local Data Directory And SQLite Migrations

**Files:**
- Create: `src/infrastructure/storage/data-paths.ts`
- Create: `src/infrastructure/storage/data-paths.test.ts`
- Create: `src/infrastructure/db/client.ts`
- Create: `src/infrastructure/db/migrate.ts`
- Create: `src/infrastructure/db/migrate.test.ts`
- Create: `src/infrastructure/db/migrations/001_initial.sql`
- Create: `scripts/migrate.ts`
- Create: `src/test/temp-data-dir.ts`

- [ ] **Step 1: Write failing path and migration tests**

```ts
// src/infrastructure/storage/data-paths.test.ts
import { resolveDataPaths } from "./data-paths";

it("keeps every authoritative file under the configured data directory", () => {
  const paths = resolveDataPaths("/tmp/trading-card-test");
  expect(paths.database).toBe("/tmp/trading-card-test/trading-card.sqlite");
  expect(paths.attachments).toBe("/tmp/trading-card-test/attachments");
  expect(paths.backups).toBe("/tmp/trading-card-test/backups");
  expect(paths.exports).toBe("/tmp/trading-card-test/exports");
});
```

```ts
// src/infrastructure/db/migrate.test.ts
import { createTestDatabase } from "@/test/temp-data-dir";

it("creates the initial schema and records its migration", () => {
  const { db, cleanup } = createTestDatabase();
  expect(
    db.prepare("select version from schema_migrations").pluck().all(),
  ).toEqual(["001_initial"]);
  expect(
    db.prepare("select name from sqlite_master where type = 'table'").pluck().all(),
  ).toContain("trading_cards");
  cleanup();
});
```

- [ ] **Step 2: Run the tests to confirm failure**

Run:

```bash
npm test -- src/infrastructure/storage/data-paths.test.ts src/infrastructure/db/migrate.test.ts
```

Expected: FAIL with unresolved modules.

- [ ] **Step 3: Implement deterministic paths and the database client**

```ts
// src/infrastructure/storage/data-paths.ts
import path from "node:path";
import os from "node:os";

export type DataPaths = {
  root: string;
  database: string;
  attachments: string;
  backups: string;
  exports: string;
};

export function resolveDataPaths(
  override = process.env.TRADING_CARD_DATA_DIR,
): DataPaths {
  const root =
    override ??
    path.join(os.homedir(), "Library", "Application Support", "TradingCard");
  return {
    root,
    database: path.join(root, "trading-card.sqlite"),
    attachments: path.join(root, "attachments"),
    backups: path.join(root, "backups"),
    exports: path.join(root, "exports"),
  };
}
```

The database client must create the directories, open SQLite with a five-second busy timeout, enable foreign keys, set `journal_mode = WAL`, set `synchronous = FULL`, and run migrations before returning the connection.

- [ ] **Step 4: Create the initial schema**

`001_initial.sql` must create these tables with foreign keys and indexes:

- `schema_migrations(version, applied_at)`
- `broker_accounts(id, name, broker, base_currency, created_at)`
- `securities(id, symbol, name, market, exchange_timezone, currency, created_at)`
- `trading_cards(id, security_id, trade_type, status, opened_trade_date, closed_trade_date, previous_card_id, created_at, updated_at)`
- `logic_versions(id, card_id, version, core_thesis, priced_in, potential_surprise, change_reason, effective_at, confirmed_at)`
- `conditions(id, card_id, logic_version_id, category, description, status, evidence, created_at, updated_at)`
- `trades(id, card_id, account_id, side, quantity, price, fee, currency, trade_date, occurred_at_utc, broker_timestamp, broker_timezone, created_at)`
- `account_snapshots(id, account_id, snapshot_date, net_liquidation, cash, positions_value, currency, created_at)`
- `card_events(id, card_id, kind, occurred_at, recorded_at, summary, payload_json)`
- `audit_log(id, entity_type, entity_id, action, before_json, after_json, occurred_at)`
- `raw_evidence(id, sha256, media_type, original_name, relative_path, source, captured_at, created_at)`
- `drafts(id, kind, status, source_text, payload_json, confidence_json, evidence_id, created_at, resolved_at)`
- `fx_rates(id, base_currency, quote_currency, rate_date, rate, source, created_at)`
- `market_prices(id, security_id, price_date, price, currency, source, created_at)`

Use `TEXT` for decimal values and ISO dates, `INTEGER` for versions, and `CHECK` constraints for enum-like fields.

- [ ] **Step 5: Run migrations and tests**

Run:

```bash
npm run db:migrate
npm test -- src/infrastructure/storage/data-paths.test.ts src/infrastructure/db/migrate.test.ts
```

Expected: migration command exits `0`; both tests PASS.

- [ ] **Step 6: Commit**

```bash
git add src/infrastructure src/test scripts/migrate.ts
git commit -m "feat: add local sqlite storage"
```

## Task 3: Implement Date, Decimal, And Accounting Rules

**Files:**
- Create: `src/domain/decimal.ts`
- Create: `src/domain/trading-date.ts`
- Create: `src/domain/trading-date.test.ts`
- Create: `src/domain/accounting.ts`
- Create: `src/domain/accounting.test.ts`

- [ ] **Step 1: Write failing accounting tests**

```ts
import { calculatePosition } from "./accounting";

it("uses moving weighted average cost per broker account", () => {
  const position = calculatePosition([
    { side: "BUY", quantity: "100", price: "10", fee: "5" },
    { side: "BUY", quantity: "50", price: "13", fee: "2" },
    { side: "SELL", quantity: "60", price: "15", fee: "3" },
  ]);

  expect(position.quantity).toBe("90");
  expect(position.averageCost).toBe("11.04666667");
  expect(position.realizedPnl).toBe("234.2");
});

it("rejects a sale larger than the confirmed long position", () => {
  expect(() =>
    calculatePosition([
      { side: "BUY", quantity: "10", price: "10", fee: "0" },
      { side: "SELL", quantity: "11", price: "12", fee: "0" },
    ]),
  ).toThrow("cannot sell more shares than the current long position");
});
```

Add date tests showing a New York trade at `2026-06-15T01:00:00Z` belongs to the local trade date `2026-06-14`, while its Beijing date is `2026-06-15`.

- [ ] **Step 2: Run tests and confirm failure**

Run:

```bash
npm test -- src/domain/accounting.test.ts src/domain/trading-date.test.ts
```

Expected: FAIL because the modules are missing.

- [ ] **Step 3: Implement canonical decimal handling**

```ts
// src/domain/decimal.ts
import Decimal from "decimal.js";

Decimal.set({ precision: 40, rounding: Decimal.ROUND_HALF_UP });

export function decimal(value: Decimal.Value): Decimal {
  return new Decimal(value);
}

export function canonical(value: Decimal.Value, places = 8): string {
  return decimal(value).toDecimalPlaces(places).toFixed().replace(/\.?0+$/, "");
}
```

- [ ] **Step 4: Implement moving weighted average**

`calculatePosition()` must:

1. Add buy fees to cost basis.
2. Keep unit cost unchanged after a partial sale.
3. Subtract sell fees from realized proceeds.
4. Reject zero/negative quantities and prices.
5. Reject short positions.
6. Return canonical decimal strings.

- [ ] **Step 5: Implement exchange-local date derivation**

Use `Intl.DateTimeFormat` with an explicit IANA timezone. Expose:

```ts
export function exchangeTradeDate(utcIso: string, exchangeTimeZone: string): string;
export function beijingDateTime(utcIso: string): string;
```

Do not derive a trade date from the computer's local timezone.

- [ ] **Step 6: Verify domain rules**

Run:

```bash
npm test -- src/domain
npm run typecheck
```

Expected: all domain tests PASS.

- [ ] **Step 7: Commit**

```bash
git add src/domain
git commit -m "feat: add trading date and accounting rules"
```

## Task 4: Add Trading Card Repositories And Lifecycle Use Cases

**Files:**
- Create: `src/domain/card.ts`
- Create: `src/application/ports.ts`
- Create: `src/application/cards/create-card.ts`
- Create: `src/application/cards/revise-logic.ts`
- Create: `src/application/cards/archive-card.ts`
- Create: `src/application/cards/card-lifecycle.test.ts`
- Create: `src/infrastructure/db/card-repository.ts`
- Create: `src/infrastructure/db/audit-repository.ts`

- [ ] **Step 1: Write the failing lifecycle test**

```ts
it("archives a fully sold card without deleting its history", () => {
  const app = createCardTestHarness();
  const card = app.createCard({
    symbol: "AAPL",
    name: "Apple",
    market: "US",
    exchangeTimeZone: "America/New_York",
    currency: "USD",
    tradeType: "FUNDAMENTAL",
    openedTradeDate: "2026-06-12",
    coreThesis: "Services growth can exceed current expectations.",
  });

  app.archiveCard(card.id, "2026-09-18");

  expect(app.cards.get(card.id)?.status).toBe("ARCHIVED");
  expect(app.cards.get(card.id)?.closedTradeDate).toBe("2026-09-18");
  expect(app.logic.list(card.id)).toHaveLength(1);
  expect(app.audit.listFor("trading_card", card.id)).toContainEqual(
    expect.objectContaining({ action: "ARCHIVE" }),
  );
});
```

Add a test proving that revising a thesis creates version `2` and preserves version `1`.

- [ ] **Step 2: Run the lifecycle tests to verify failure**

Run:

```bash
npm test -- src/application/cards/card-lifecycle.test.ts
```

Expected: FAIL because the use cases are not defined.

- [ ] **Step 3: Define the repository ports**

```ts
export interface CardRepository {
  create(input: NewCardRecord): TradingCard;
  get(id: string): TradingCard | null;
  list(status?: CardStatus): TradingCardSummary[];
  archive(id: string, closedTradeDate: string, updatedAt: string): void;
}

export interface LogicRepository {
  append(input: NewLogicVersion): LogicVersion;
  latest(cardId: string): LogicVersion | null;
  list(cardId: string): LogicVersion[];
}

export interface AuditRepository {
  append(entry: AuditEntry): void;
  listFor(entityType: string, entityId: string): AuditEntry[];
}
```

- [ ] **Step 4: Implement transactional use cases**

`createCard()` must create or reuse the security, create the card, create logic version `1`, append a `CARD_CREATED` event, and append audit entries in one SQLite transaction.

`reviseLogic()` must append a new immutable version with `changeReason` and `confirmedAt`.

`archiveCard()` must update status to `ARCHIVED`, set `closedTradeDate`, append an event, and retain every related record.

- [ ] **Step 5: Verify lifecycle behavior**

Run:

```bash
npm test -- src/application/cards/card-lifecycle.test.ts
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/domain/card.ts src/application src/infrastructure/db/card-repository.ts src/infrastructure/db/audit-repository.ts
git commit -m "feat: add versioned trading card lifecycle"
```

## Task 5: Add Conditions And Confirmed Trades

**Files:**
- Create: `src/application/conditions/manage-condition.ts`
- Create: `src/application/conditions/manage-condition.test.ts`
- Create: `src/infrastructure/db/condition-repository.ts`
- Create: `src/application/trades/record-trade.ts`
- Create: `src/application/trades/record-trade.test.ts`
- Create: `src/infrastructure/db/trade-repository.ts`
- Create: `src/infrastructure/db/event-repository.ts`

- [ ] **Step 1: Write failing condition and trade tests**

```ts
it("records an LLM suggestion without changing the confirmed condition status", () => {
  const result = suggestConditionStatus({
    currentStatus: "NOT_TRIGGERED",
    suggestedStatus: "NEAR_TRIGGER",
    evidence: "Gross margin fell below the review threshold.",
  });
  expect(result.confirmedStatus).toBe("NOT_TRIGGERED");
  expect(result.pendingSuggestion?.status).toBe("NEAR_TRIGGER");
});
```

```ts
it("records a confirmed trade and recalculates only its broker account", () => {
  const app = createTradeTestHarness();
  app.recordTrade(confirmedBuy({ accountId: "ibkr", quantity: "100", price: "10" }));
  app.recordTrade(confirmedBuy({ accountId: "caixin", quantity: "20", price: "8" }));

  expect(app.positions.get("ibkr").quantity).toBe("100");
  expect(app.positions.get("caixin").quantity).toBe("20");
  expect(app.cards.aggregatePosition().quantity).toBe("120");
});
```

- [ ] **Step 2: Run tests and confirm failure**

Run:

```bash
npm test -- src/application/conditions src/application/trades
```

Expected: FAIL with unresolved use cases.

- [ ] **Step 3: Implement condition confirmation**

Condition mutations must distinguish:

- `createCondition`: immediately confirmed user-authored condition.
- `suggestConditionStatus`: pending suggestion only.
- `confirmConditionStatus`: updates status, stores evidence, appends event and audit entry.
- `rejectConditionSuggestion`: keeps confirmed status and records rejection.

- [ ] **Step 4: Implement confirmed trade recording**

`recordTrade()` must validate with Zod, derive the exchange-local trade date, reject unsupported short sales, insert the trade, recalculate the affected account position, append a card event, and append an audit record in one transaction.

When the aggregate card quantity reaches zero after a sale, the use case must archive the card with that trade date. It must never delete the card.

- [ ] **Step 5: Verify**

Run:

```bash
npm test -- src/application/conditions src/application/trades
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/application/conditions src/application/trades src/infrastructure/db
git commit -m "feat: record confirmed trades and conditions"
```

## Task 6: Build Manual Entry Server Actions And Forms

**Files:**
- Create: `src/app/actions/cards.ts`
- Create: `src/app/actions/trades.ts`
- Create: `src/app/actions/conditions.ts`
- Create: `src/components/cards/new-card-form.tsx`
- Create: `src/components/trades/trade-form.tsx`
- Create: `src/components/conditions/condition-editor.tsx`
- Create: `src/app/cards/new/page.tsx`
- Create: `src/app/cards/[id]/edit/page.tsx`
- Create: `src/app/actions/actions.test.ts`

- [ ] **Step 1: Write failing Server Action tests**

Test the action functions as ordinary async functions with `FormData`. Verify:

- empty core thesis returns a field error;
- unsupported trade type is rejected;
- a sale above current quantity returns a domain error;
- successful actions return the created ID and no error.

```ts
const result = await createCardAction(
  formData({
    symbol: "AAPL",
    name: "Apple",
    market: "US",
    exchangeTimeZone: "America/New_York",
    currency: "USD",
    tradeType: "FUNDAMENTAL",
    openedTradeDate: "2026-06-12",
    coreThesis: "",
  }),
);
expect(result.fieldErrors?.coreThesis).toEqual(["核心逻辑不能为空"]);
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- src/app/actions/actions.test.ts
```

Expected: FAIL because actions are missing.

- [ ] **Step 3: Implement Zod-backed actions**

Each action must:

1. Parse `FormData` with a named Zod schema.
2. Return serializable field errors without throwing for user mistakes.
3. Call one application use case.
4. Revalidate the affected paths.
5. Never issue SQL directly.

- [ ] **Step 4: Implement accessible forms**

Forms must include explicit labels, inline errors, disabled pending state, and a confirmation summary for trades. The trade form must show the chosen account, direction, quantity, price, fee, currency, broker timestamp, and exchange-local trade date before final submission.

- [ ] **Step 5: Verify form and action tests**

Run:

```bash
npm test -- src/app/actions src/components
npm run typecheck
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/app/actions src/app/cards src/components
git commit -m "feat: add manual card and trade entry"
```

## Task 7: Build Card Detail, Timeline, And Historical Archive

**Files:**
- Create: `src/app/cards/[id]/page.tsx`
- Create: `src/app/cards/page.tsx`
- Create: `src/app/history/page.tsx`
- Create: `src/components/cards/card-header.tsx`
- Create: `src/components/cards/current-logic.tsx`
- Create: `src/components/cards/logic-history.tsx`
- Create: `src/components/cards/card-timeline.tsx`
- Create: `src/components/cards/card-list.tsx`
- Create: `src/components/cards/card-detail.test.tsx`

- [ ] **Step 1: Write failing component tests**

```tsx
it("labels a closed card as archived and keeps its timeline visible", () => {
  render(<CardDetailView card={archivedCardFixture()} />);
  expect(screen.getByText("已清仓归档")).toBeInTheDocument();
  expect(screen.getByText("建仓")).toBeInTheDocument();
  expect(screen.getByText("清仓")).toBeInTheDocument();
  expect(screen.getByRole("link", { name: "上一轮交易" })).toBeInTheDocument();
});
```

Add a test showing logic versions in reverse chronological order with change reason and effective date.

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- src/components/cards/card-detail.test.tsx
```

Expected: FAIL because the components are missing.

- [ ] **Step 3: Implement read models**

Add repository queries returning a `CardDetail` read model containing:

- security and card status;
- account-level and aggregate positions;
- latest logic and all logic versions;
- grouped condition lists;
- chronological events;
- previous and next card links;
- realized and unrealized PnL where inputs exist.

- [ ] **Step 4: Implement pages**

`/cards` lists active cards. `/history` lists archived cards and supports URL query filters for market, trade type, opened date, closed date, and result sign. `/cards/[id]` renders the full read model.

Use server components for reads. Keep client components limited to forms and interactive filters.

- [ ] **Step 5: Verify**

Run:

```bash
npm test -- src/components/cards
npm run typecheck
npm run build
```

Expected: tests PASS and production build exits `0`.

- [ ] **Step 6: Commit**

```bash
git add src/app/cards src/app/history src/components/cards src/infrastructure/db
git commit -m "feat: add card history and timeline views"
```

## Task 8: Add Account Snapshots And The Honest Dashboard

**Files:**
- Create: `src/application/snapshots/record-snapshot.ts`
- Create: `src/application/snapshots/record-snapshot.test.ts`
- Create: `src/infrastructure/db/snapshot-repository.ts`
- Create: `src/infrastructure/db/dashboard-query.ts`
- Create: `src/app/actions/snapshots.ts`
- Create: `src/components/dashboard/summary-cards.tsx`
- Create: `src/components/dashboard/net-worth-chart.tsx`
- Create: `src/components/dashboard/review-queue.tsx`
- Modify: `src/app/page.tsx`
- Create: `src/app/page.integration.test.tsx`

- [ ] **Step 1: Write failing snapshot tests**

```ts
it("stores discrete broker snapshot points without inventing missing days", () => {
  const series = buildNetWorthSeries([
    { date: "2026-06-01", cnyValue: "100000" },
    { date: "2026-06-08", cnyValue: "104000" },
  ]);

  expect(series).toEqual([
    { date: "2026-06-01", value: "100000", kind: "BROKER_SNAPSHOT" },
    { date: "2026-06-08", value: "104000", kind: "BROKER_SNAPSHOT" },
  ]);
});
```

Add tests that “待复核” includes conditions with `NEAR_TRIGGER` or `TRIGGERED` and excludes `NOT_TRIGGERED`.

- [ ] **Step 2: Run tests and confirm failure**

Run:

```bash
npm test -- src/application/snapshots src/app/page.integration.test.tsx
```

Expected: FAIL.

- [ ] **Step 3: Implement snapshots and dashboard query**

Snapshots require account, explicit snapshot date, net liquidation, cash, positions value, and currency. The dashboard query must return:

- latest total account value by currency;
- known CNY-converted total only where FX exists;
- active cards;
- account-level and aggregate positions;
- realized and unrealized PnL with freshness timestamps;
- discrete net-worth points;
- recent card events;
- review queue.

Never fill missing dates with fabricated broker values.

- [ ] **Step 4: Implement the dashboard**

The page must visibly label:

- “券商快照” for confirmed account values;
- “系统估算” for calculated current values;
- “缺少汇率” or “缺少行情” where conversion is incomplete;
- the last update time for prices and snapshots.

The chart may use an accessible SVG implementation; do not add a chart library for the first version.

- [ ] **Step 5: Verify**

Run:

```bash
npm test -- src/application/snapshots src/app/page.integration.test.tsx
npm run build
```

Expected: PASS.

- [ ] **Step 6: Commit**

```bash
git add src/application/snapshots src/infrastructure/db src/app/page.tsx src/app/actions/snapshots.ts src/components/dashboard
git commit -m "feat: add account snapshot dashboard"
```

## Task 9: Add Export, Backup, Integrity Checks, And Restore Verification

**Files:**
- Create: `src/infrastructure/storage/export-service.ts`
- Create: `src/infrastructure/storage/export-service.test.ts`
- Create: `src/infrastructure/storage/backup-service.ts`
- Create: `src/infrastructure/storage/backup-service.test.ts`
- Create: `src/infrastructure/storage/integrity-service.ts`
- Create: `scripts/export-data.ts`
- Create: `scripts/backup.ts`
- Create: `scripts/check-integrity.ts`
- Create: `scripts/verify-restore.ts`
- Create: `docs/operations/local-data.md`

- [ ] **Step 1: Write failing backup and export tests**

```ts
it("exports versioned JSON and preserves decimal strings", async () => {
  const archive = await exportAll(testContext());
  expect(archive.manifest.formatVersion).toBe(1);
  expect(archive.data.trades[0].price).toBe("10.125");
  expect(archive.manifest.tables).toContain("trading_cards");
});
```

```ts
it("creates a restorable online backup while WAL mode is active", async () => {
  const backupPath = await createOnlineBackup(testContext());
  const report = await verifyRestore(backupPath);
  expect(report.integrity).toBe("ok");
  expect(report.cardCount).toBe(1);
});
```

- [ ] **Step 2: Run tests to verify failure**

Run:

```bash
npm test -- src/infrastructure/storage/export-service.test.ts src/infrastructure/storage/backup-service.test.ts
```

Expected: FAIL.

- [ ] **Step 3: Implement export**

Export must create a timestamped directory containing:

- `manifest.json` with format version, created time, app version, table counts, and SHA-256 hashes;
- one JSON file per table;
- CSV files for cards, trades, account snapshots, and conditions;
- a copied `attachments/` tree;
- the active methodology document versions when they are introduced.

Write to a temporary directory first and atomically rename only after hashes succeed.

- [ ] **Step 4: Implement online backup and verification**

Use `better-sqlite3`'s backup API, not a raw copy of the live database. After backup:

1. Open the backup read-only.
2. Run `PRAGMA integrity_check`.
3. Verify required tables.
4. Compare critical table counts.
5. Write a JSON verification report beside the backup.

- [ ] **Step 5: Document recovery**

`docs/operations/local-data.md` must give exact commands to:

- locate the data directory;
- run an on-demand backup;
- run integrity checks;
- restore into a new temporary directory;
- start the app against the restored copy;
- replace the production copy only after verification.

- [ ] **Step 6: Verify**

Run:

```bash
npm test -- src/infrastructure/storage
npm run backup
npm run db:integrity
npm run export
```

Expected: tests PASS and each command prints the created artifact path plus a successful integrity result.

- [ ] **Step 7: Commit**

```bash
git add src/infrastructure/storage scripts docs/operations
git commit -m "feat: add durable export and backup"
```

## Task 10: Prove The Core Workflow End To End

**Files:**
- Create: `tests/e2e/core-ledger.spec.ts`
- Create: `tests/e2e/fixtures.ts`
- Create: `tests/e2e/global-setup.ts`
- Create: `README.md`
- Modify: `playwright.config.ts`

- [ ] **Step 1: Write the failing end-to-end scenario**

```ts
test("creates, trades, reviews, and archives a card without losing history", async ({
  page,
}) => {
  await page.goto("/cards/new");
  await page.getByLabel("股票代码").fill("AAPL");
  await page.getByLabel("股票名称").fill("Apple");
  await page.getByLabel("交易类型").selectOption("FUNDAMENTAL");
  await page.getByLabel("核心逻辑").fill("Services growth can exceed expectations.");
  await page.getByRole("button", { name: "创建卡片" }).click();

  await page.getByRole("button", { name: "记录交易" }).click();
  await fillTrade(page, { side: "BUY", quantity: "100", price: "10" });
  await page.getByRole("button", { name: "确认写入" }).click();

  await page.getByRole("button", { name: "记录交易" }).click();
  await fillTrade(page, { side: "SELL", quantity: "100", price: "12" });
  await page.getByRole("button", { name: "确认写入" }).click();

  await expect(page.getByText("已清仓归档")).toBeVisible();
  await expect(page.getByText("建仓")).toBeVisible();
  await expect(page.getByText("清仓")).toBeVisible();
});
```

- [ ] **Step 2: Run it to confirm failure**

Run:

```bash
npm run test:e2e -- tests/e2e/core-ledger.spec.ts
```

Expected: FAIL because the Playwright web server does not yet use a clean E2E data directory.

- [ ] **Step 3: Isolate the E2E database and attachments**

```ts
// tests/e2e/global-setup.ts
import fs from "node:fs/promises";
import path from "node:path";

export const e2eDataDir = path.resolve(".tmp/e2e-data");

export default async function globalSetup() {
  await fs.rm(e2eDataDir, { recursive: true, force: true });
  await fs.mkdir(e2eDataDir, { recursive: true });
}
```

```ts
// playwright.config.ts
import { defineConfig } from "@playwright/test";
import path from "node:path";

const dataDir = path.resolve(".tmp/e2e-data");

export default defineConfig({
  testDir: "tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: { baseURL: "http://127.0.0.1:3000" },
  webServer: {
    command: "npm run dev",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    env: {
      ...process.env,
      TRADING_CARD_DATA_DIR: dataDir,
    },
  },
});
```

Add `.tmp/` to `.gitignore`. Do not add LLM, OCR, remote access, or external market providers in this task.

- [ ] **Step 4: Write the local run guide**

`README.md` must include:

```bash
npm install
cp .env.example .env.local
npm run db:migrate
npm run dev
```

It must state that the server binds to `127.0.0.1`, explain `TRADING_CARD_DATA_DIR`, and link to `docs/operations/local-data.md`.

- [ ] **Step 5: Run the complete verification suite**

Run:

```bash
npm run lint
npm run typecheck
npm test
npm run build
npm run test:e2e
npm run db:integrity
```

Expected: every command exits `0`.

- [ ] **Step 6: Commit**

```bash
git add tests README.md playwright.config.ts
git commit -m "test: verify core trading card workflow"
```

## Completion Criteria

This plan is complete only when:

- the app runs locally at `127.0.0.1`;
- a user can create a card with the three minimum required fields;
- logic revisions preserve every previous version;
- conditions have confirmed status and separate pending suggestions;
- trades calculate account-level moving weighted average cost;
- a full sale archives rather than deletes a card;
- the history page retains the complete timeline;
- account snapshots produce an honest, sparse net-worth history;
- export, online backup, integrity check, and restore verification work;
- lint, types, unit tests, production build, and E2E tests all pass.

## Official References

- Next.js App Router and self-hosting documentation.
- Next.js Vitest and Playwright testing guides.
- SQLite WAL and Online Backup API documentation.
- `better-sqlite3` backup API documentation.
