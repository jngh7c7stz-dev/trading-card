// @vitest-environment node

import { describe, expect, it } from "vitest";
import { createTestDatabase } from "@/test/temp-data-dir";
import { migrateDatabase } from "./migrate";

describe("database migrations", () => {
  it("creates the initial ledger schema and records the migration", () => {
    const testDatabase = createTestDatabase();

    try {
      const migrationRows = testDatabase.database
        .prepare<[], { version: string }>(
          "SELECT version FROM schema_migrations ORDER BY version",
        )
        .all();
      const tableRows = testDatabase.database
        .prepare<[], { name: string }>(
          "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
        )
        .all();

      expect(migrationRows.map(({ version }) => version)).toEqual([
        "001_initial",
      ]);
      expect(tableRows.map(({ name }) => name)).toContain("trading_cards");
    } finally {
      testDatabase.cleanup();
    }
  });

  it("does not reapply an already recorded migration", () => {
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
});
