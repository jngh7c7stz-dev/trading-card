// @vitest-environment node

import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  createRawTestDatabase,
  createTestDatabase,
} from "@/test/temp-data-dir";
import {
  migrateDatabase,
  type MigrationDefinition,
} from "./migrate";

const expectedTables = [
  "account_snapshots",
  "audit_log",
  "broker_accounts",
  "card_events",
  "conditions",
  "drafts",
  "fx_rates",
  "logic_versions",
  "market_prices",
  "raw_evidence",
  "schema_migrations",
  "securities",
  "trades",
  "trading_cards",
];

const criticalIndexes = [
  "account_snapshots_account_date_unique",
  "conditions_card_status_idx",
  "fx_rates_pair_date_source_unique",
  "logic_versions_card_version_unique",
  "market_prices_security_date_source_unique",
  "raw_evidence_sha256_unique",
  "securities_market_symbol_unique",
  "trades_card_trade_date_idx",
];

function migration(
  version: string,
  sql: string,
): MigrationDefinition {
  return {
    version,
    loadSql: () => sql,
  };
}

function createMigrationHistory(
  database: ReturnType<typeof createRawTestDatabase>["database"],
  versions: readonly string[],
): void {
  database.exec(`
    CREATE TABLE schema_migrations (
      version TEXT PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);
  const insert = database.prepare(
    "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
  );

  for (const [index, version] of versions.entries()) {
    insert.run(version, new Date(index).toISOString());
  }
}

function getUserSchema(
  database: ReturnType<typeof createRawTestDatabase>["database"],
): unknown[] {
  return database
    .prepare(
      `SELECT type, name, sql
       FROM sqlite_master
       WHERE name NOT LIKE 'sqlite_%'
       ORDER BY type, name`,
    )
    .all();
}

describe("database migrations", () => {
  it("creates the complete initial ledger schema and critical indexes", () => {
    const testDatabase = createTestDatabase();

    try {
      const versions = testDatabase.database
        .prepare<[], { version: string }>(
          "SELECT version FROM schema_migrations ORDER BY rowid",
        )
        .all()
        .map(({ version }) => version);
      const tables = testDatabase.database
        .prepare<[], { name: string }>(
          `SELECT name
           FROM sqlite_master
           WHERE type = 'table' AND name NOT LIKE 'sqlite_%'
           ORDER BY name`,
        )
        .all()
        .map(({ name }) => name);
      const indexes = testDatabase.database
        .prepare<[], { name: string }>(
          `SELECT name
           FROM sqlite_master
           WHERE type = 'index' AND sql IS NOT NULL
           ORDER BY name`,
        )
        .all()
        .map(({ name }) => name);

      expect(versions).toEqual(["001_initial"]);
      expect(tables).toEqual(expectedTables);
      expect(indexes).toEqual(expect.arrayContaining(criticalIndexes));
    } finally {
      testDatabase.cleanup();
    }
  });

  it("configures durable SQLite pragmas and enforces foreign keys", () => {
    const testDatabase = createTestDatabase();

    try {
      expect(
        testDatabase.database.pragma("foreign_keys", { simple: true }),
      ).toBe(1);
      expect(
        testDatabase.database.pragma("busy_timeout", { simple: true }),
      ).toBe(5_000);
      expect(
        testDatabase.database.pragma("journal_mode", { simple: true }),
      ).toBe("wal");
      expect(
        testDatabase.database.pragma("synchronous", { simple: true }),
      ).toBe(2);

      expect(() =>
        testDatabase.database
          .prepare(
            `INSERT INTO trading_cards (
              id,
              security_id,
              trade_type,
              status,
              opened_trade_date,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "card-without-security",
            "missing-security",
            "TREND",
            "OPEN",
            "2026-06-15",
            "2026-06-15T00:00:00.000Z",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/foreign key/i);
    } finally {
      testDatabase.cleanup();
    }
  });

  it("rejects invalid JSON and blank authoritative paths", () => {
    const testDatabase = createTestDatabase();

    try {
      const database = testDatabase.database;
      database
        .prepare(
          `INSERT INTO securities (
            id, symbol, name, market, exchange_timezone, currency, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          "security-1",
          "TEST",
          "Test Security",
          "US",
          "America/New_York",
          "USD",
          "2026-06-15T00:00:00.000Z",
        );
      database
        .prepare(
          `INSERT INTO trading_cards (
            id,
            security_id,
            trade_type,
            status,
            opened_trade_date,
            created_at,
            updated_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          "card-1",
          "security-1",
          "EVENT",
          "OPEN",
          "2026-06-15",
          "2026-06-15T00:00:00.000Z",
          "2026-06-15T00:00:00.000Z",
        );

      expect(() =>
        database
          .prepare(
            `INSERT INTO card_events (
              id, card_id, kind, occurred_at, recorded_at, summary, payload_json
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "event-1",
            "card-1",
            "NOTE",
            "2026-06-15T00:00:00.000Z",
            "2026-06-15T00:00:00.000Z",
            "Invalid JSON",
            "{not-json}",
          ),
      ).toThrow(/check constraint/i);
      expect(() =>
        database
          .prepare(
            `INSERT INTO audit_log (
              id, entity_type, entity_id, action, before_json, occurred_at
            ) VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "audit-1",
            "trading_card",
            "card-1",
            "UPDATE",
            "{not-json}",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
      expect(() =>
        database
          .prepare(
            `INSERT INTO audit_log (
              id, entity_type, entity_id, action, after_json, occurred_at
            ) VALUES (?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "audit-2",
            "trading_card",
            "card-1",
            "UPDATE",
            "{not-json}",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
      expect(() =>
        database
          .prepare(
            `INSERT INTO drafts (
              id,
              kind,
              status,
              source_text,
              payload_json,
              confidence_json,
              created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "draft-1",
            "CARD",
            "PENDING",
            "source",
            "{}",
            "{not-json}",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
      expect(() =>
        database
          .prepare(
            `INSERT INTO drafts (
              id,
              kind,
              status,
              source_text,
              payload_json,
              confidence_json,
              created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "draft-2",
            "CARD",
            "PENDING",
            "source",
            "{not-json}",
            "{}",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
      expect(() =>
        database
          .prepare(
            `INSERT INTO raw_evidence (
              id,
              sha256,
              media_type,
              original_name,
              relative_path,
              source,
              captured_at,
              created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "evidence-1",
            "a".repeat(64),
            "text/plain",
            "evidence.txt",
            "   ",
            "manual",
            "2026-06-15T00:00:00.000Z",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
    } finally {
      testDatabase.cleanup();
    }
  });

  it("enforces trading card status and closed date consistency", () => {
    const testDatabase = createTestDatabase();

    try {
      const database = testDatabase.database;
      database
        .prepare(
          `INSERT INTO securities (
            id, symbol, name, market, exchange_timezone, currency, created_at
          ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .run(
          "security-1",
          "TEST",
          "Test Security",
          "US",
          "America/New_York",
          "USD",
          "2026-06-15T00:00:00.000Z",
        );

      expect(() =>
        database
          .prepare(
            `INSERT INTO trading_cards (
              id,
              security_id,
              trade_type,
              status,
              opened_trade_date,
              closed_trade_date,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "open-with-close",
            "security-1",
            "EVENT",
            "OPEN",
            "2026-06-15",
            "2026-06-16",
            "2026-06-15T00:00:00.000Z",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
      expect(() =>
        database
          .prepare(
            `INSERT INTO trading_cards (
              id,
              security_id,
              trade_type,
              status,
              opened_trade_date,
              created_at,
              updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "closed-without-close",
            "security-1",
            "EVENT",
            "ARCHIVED",
            "2026-06-15",
            "2026-06-15T00:00:00.000Z",
            "2026-06-15T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
    } finally {
      testDatabase.cleanup();
    }
  });

  it("rejects invalid account snapshot money at the database boundary", () => {
    const testDatabase = createTestDatabase();

    try {
      const database = testDatabase.database;
      database
        .prepare(
          `INSERT INTO broker_accounts (
            id, name, broker, base_currency, created_at
          ) VALUES (?, ?, ?, ?, ?)`,
        )
        .run(
          "ibkr",
          "IBKR",
          "IBKR",
          "USD",
          "2026-06-01T00:00:00.000Z",
        );

      expect(() =>
        database
          .prepare(
            `INSERT INTO account_snapshots (
              id,
              account_id,
              snapshot_date,
              net_liquidation,
              cash,
              positions_value,
              currency,
              created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          )
          .run(
            "snapshot-1",
            "ibkr",
            "2026-06-01",
            "not-money",
            "bad-cash",
            "100",
            "USD",
            "2026-06-01T00:00:00.000Z",
          ),
      ).toThrow(/check constraint/i);
    } finally {
      testDatabase.cleanup();
    }
  });

  it("is idempotent after the manifest has been applied", () => {
    const testDatabase = createTestDatabase();

    try {
      expect(migrateDatabase(testDatabase.database).applied).toEqual([]);
      expect(
        testDatabase.database
          .prepare<[], { count: number }>(
            "SELECT COUNT(*) AS count FROM schema_migrations",
          )
          .get()?.count,
      ).toBe(1);
    } finally {
      testDatabase.cleanup();
    }
  });

  it("makes repeated successful test cleanup safe", () => {
    const testDatabase = createTestDatabase();
    const { root } = testDatabase;

    testDatabase.cleanup();

    expect(existsSync(root)).toBe(false);
    expect(() => testDatabase.cleanup()).not.toThrow();
  });

  it("applies only the missing suffix after a valid migration prefix", () => {
    const testDatabase = createRawTestDatabase();
    const manifest = [
      migration(
        "001_initial",
        "CREATE TABLE should_not_be_reapplied (id TEXT PRIMARY KEY);",
      ),
      migration(
        "002_followup",
        "CREATE TABLE prefix_probe (id TEXT PRIMARY KEY);",
      ),
    ];

    try {
      createMigrationHistory(testDatabase.database, ["001_initial"]);

      expect(migrateDatabase(testDatabase.database, manifest)).toEqual({
        applied: ["002_followup"],
        current: ["001_initial", "002_followup"],
      });
      expect(
        testDatabase.database
          .prepare(
            "SELECT name FROM sqlite_master WHERE name = 'prefix_probe'",
          )
          .get(),
      ).toBeDefined();
      expect(
        testDatabase.database
          .prepare(
            `SELECT name
             FROM sqlite_master
             WHERE name = 'should_not_be_reapplied'`,
          )
          .get(),
      ).toBeUndefined();
    } finally {
      testDatabase.cleanup();
    }
  });

  it("rolls back all statements and history recording for a failed migration", () => {
    const testDatabase = createRawTestDatabase();
    const failingManifest = [
      migration(
        "001_failure",
        `
          CREATE TABLE rollback_probe (id TEXT PRIMARY KEY);
          INSERT INTO missing_table (id) VALUES ('failure');
        `,
      ),
    ];

    try {
      expect(() =>
        migrateDatabase(testDatabase.database, failingManifest),
      ).toThrow();
      expect(
        testDatabase.database
          .prepare(
            "SELECT name FROM sqlite_master WHERE name = 'rollback_probe'",
          )
          .get(),
      ).toBeUndefined();
      expect(
        testDatabase.database
          .prepare<[], { count: number }>(
            "SELECT COUNT(*) AS count FROM schema_migrations",
          )
          .get()?.count,
      ).toBe(0);
    } finally {
      testDatabase.cleanup();
    }
  });

  it.each([
    ["unknown future", ["999_future"]],
    ["gapped", ["002_followup"]],
    ["out-of-order", ["002_followup", "001_initial"]],
  ])(
    "rejects a %s migration history without modifying the schema",
    (_label, history) => {
      const testDatabase = createRawTestDatabase();
      const manifest = [
        migration(
          "001_initial",
          "CREATE TABLE should_not_be_applied (id TEXT PRIMARY KEY);",
        ),
        migration(
          "002_followup",
          "CREATE TABLE should_also_not_be_applied (id TEXT PRIMARY KEY);",
        ),
      ];

      try {
        createMigrationHistory(testDatabase.database, history);
        const schemaBefore = getUserSchema(testDatabase.database);

        expect(() =>
          migrateDatabase(testDatabase.database, manifest),
        ).toThrow(/migration history/i);
        expect(getUserSchema(testDatabase.database)).toEqual(schemaBefore);
      } finally {
        testDatabase.cleanup();
      }
    },
  );

  it("rejects duplicate manifest versions before writing migration state", () => {
    const testDatabase = createRawTestDatabase();
    const duplicateManifest = [
      migration("001_duplicate", "SELECT 1;"),
      migration("001_duplicate", "SELECT 2;"),
    ];

    try {
      expect(() =>
        migrateDatabase(testDatabase.database, duplicateManifest),
      ).toThrow(/duplicate migration version/i);
      expect(getUserSchema(testDatabase.database)).toEqual([]);
    } finally {
      testDatabase.cleanup();
    }
  });
});
