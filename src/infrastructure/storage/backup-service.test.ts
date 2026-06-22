import { afterEach, describe, expect, it } from "vitest";
import { existsSync } from "node:fs";
import { createTestDatabase, type TestDatabase } from "@/test/temp-data-dir";
import { createOnlineBackup, verifyRestore } from "./backup-service";

let context: TestDatabase | null = null;

afterEach(() => {
  context?.cleanup();
  context = null;
});

describe("backup service", () => {
  it("creates a restorable online backup while WAL mode is active", async () => {
    context = createTestDatabase();
    seedCard(context);

    const backup = await createOnlineBackup({
      database: context.database,
      paths: context.client.paths,
      now: () => "2026-06-22T10:00:00.000Z",
    });
    const report = verifyRestore(backup.backupPath, {
      sourceDatabase: context.database,
    });

    expect(existsSync(backup.backupPath)).toBe(true);
    expect(report.integrity).toBe("ok");
    expect(report.cardCount).toBe(1);
    expect(report.integrityDetails).toEqual(["ok"]);
    expect(report.foreignKeyViolations).toEqual([]);
    expect(report.countMismatches).toEqual([]);
    expect(report.tableCounts).toEqual(report.sourceTableCounts);
    expect(existsSync(report.reportPath)).toBe(true);
  });

  it("fails verification when source and backup critical table counts differ", async () => {
    context = createTestDatabase();
    seedCard(context);
    const backup = await createOnlineBackup({
      database: context.database,
      paths: context.client.paths,
      now: () => "2026-06-22T11:00:00.000Z",
    });
    seedSecondCard(context);

    const report = verifyRestore(backup.backupPath, {
      sourceDatabase: context.database,
    });

    expect(report.integrity).toBe("failed");
    expect(report.countMismatches).toContainEqual(
      expect.objectContaining({
        table: "trading_cards",
        backupCount: 1,
        sourceCount: 2,
      }),
    );
  });
});

function seedCard(context: TestDatabase): void {
  context.database
    .prepare(
      `INSERT INTO securities (
        id, symbol, name, market, exchange_timezone, currency, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      "security-1",
      "AAPL",
      "Apple Inc.",
      "US",
      "America/New_York",
      "USD",
      "2026-06-01T00:00:00.000Z",
    );
  context.database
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
      "FUNDAMENTAL",
      "OPEN",
      "2026-06-01",
      "2026-06-01T00:00:00.000Z",
      "2026-06-01T00:00:00.000Z",
    );
}

function seedSecondCard(context: TestDatabase): void {
  context.database
    .prepare(
      `INSERT INTO securities (
        id, symbol, name, market, exchange_timezone, currency, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
    )
    .run(
      "security-2",
      "MSFT",
      "Microsoft",
      "US",
      "America/New_York",
      "USD",
      "2026-06-01T00:00:00.000Z",
    );
  context.database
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
      "card-2",
      "security-2",
      "TREND",
      "OPEN",
      "2026-06-02",
      "2026-06-02T00:00:00.000Z",
      "2026-06-02T00:00:00.000Z",
    );
}
