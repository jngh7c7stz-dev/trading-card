import { afterEach, describe, expect, it } from "vitest";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { createTestDatabase, type TestDatabase } from "@/test/temp-data-dir";
import { exportAll } from "./export-service";

let context: TestDatabase | null = null;

afterEach(() => {
  context?.cleanup();
  context = null;
});

describe("exportAll", () => {
  it("exports versioned JSON and preserves decimal strings", async () => {
    context = createTestDatabase();
    seedTrade(context, "10.125");

    const archive = await exportAll({
      database: context.database,
      paths: context.client.paths,
      now: () => "2026-06-22T10:00:00.000Z",
      appVersion: "test",
    });

    expect(archive.manifest.formatVersion).toBe(1);
    expect(archive.data.trades[0]).toEqual(
      expect.objectContaining({ price: "10.125" }),
    );
    expect(archive.manifest.tables.map((table) => table.name)).toContain(
      "trading_cards",
    );
    expect(existsSync(path.join(archive.exportPath, "manifest.json"))).toBe(
      true,
    );
    expect(existsSync(path.join(archive.exportPath, "trades.csv"))).toBe(true);
  });

  it("includes copied attachments in the manifest hashes", async () => {
    context = createTestDatabase();
    const attachmentPath = path.join(
      context.client.paths.attachments,
      "evidence",
      "note.txt",
    );
    mkdirSync(path.dirname(attachmentPath), { recursive: true });
    writeFileSync(attachmentPath, "source note", "utf8");

    const archive = await exportAll({
      database: context.database,
      paths: context.client.paths,
      now: () => "2026-06-22T11:00:00.000Z",
      appVersion: "test",
    });

    expect(archive.manifest.files).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "attachments/evidence/note.txt" }),
      ]),
    );
  });
});

function seedTrade(context: TestDatabase, price: string): void {
  const db = context.database;
  db.prepare(
    `INSERT INTO broker_accounts (
      id, name, broker, base_currency, created_at
    ) VALUES ('ibkr', 'IBKR', 'IBKR', 'USD', '2026-06-01T00:00:00.000Z')`,
  ).run();
  db.prepare(
    `INSERT INTO securities (
      id, symbol, name, market, exchange_timezone, currency, created_at
    ) VALUES (
      'security-1',
      'AAPL',
      'Apple Inc.',
      'US',
      'America/New_York',
      'USD',
      '2026-06-01T00:00:00.000Z'
    )`,
  ).run();
  db.prepare(
    `INSERT INTO trading_cards (
      id,
      security_id,
      trade_type,
      status,
      opened_trade_date,
      created_at,
      updated_at
    ) VALUES (
      'card-1',
      'security-1',
      'FUNDAMENTAL',
      'OPEN',
      '2026-06-01',
      '2026-06-01T00:00:00.000Z',
      '2026-06-01T00:00:00.000Z'
    )`,
  ).run();
  db.prepare(
    `INSERT INTO trades (
      id,
      card_id,
      account_id,
      side,
      quantity,
      price,
      fee,
      currency,
      trade_date,
      occurred_at_utc,
      broker_timestamp,
      broker_timezone,
      created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    "trade-1",
    "card-1",
    "ibkr",
    "BUY",
    "1",
    price,
    "0",
    "USD",
    "2026-06-01",
    "2026-06-01T14:30:00.000Z",
    "2026-06-01 10:30:00",
    "America/New_York",
    "2026-06-01T14:30:00.000Z",
  );
}
