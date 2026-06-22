import { afterEach, describe, expect, it } from "vitest";
import { SqliteAuditRepository } from "@/infrastructure/db/audit-repository";
import { SqliteSnapshotRepository } from "@/infrastructure/db/snapshot-repository";
import { SqliteAccountRepository } from "@/infrastructure/db/trade-repository";
import { createTestDatabase, type TestDatabase } from "@/test/temp-data-dir";
import { buildNetWorthSeries, recordSnapshot } from "./record-snapshot";

let context: TestDatabase | null = null;

afterEach(() => {
  context?.cleanup();
  context = null;
});

describe("recordSnapshot", () => {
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

  it("records a broker snapshot and keeps one authoritative point per account day", () => {
    context = createTestDatabase();
    const repositories = createRepositories(context);

    const first = recordSnapshot({
      ...repositories,
      database: context.database,
      accountId: "ibkr",
      accountName: "IBKR 主账户",
      broker: "IBKR",
      accountBaseCurrency: "USD",
      snapshotDate: "2026-06-01",
      netLiquidation: "100000",
      cash: "25000",
      positionsValue: "75000",
      currency: "USD",
      now: () => "2026-06-01T15:00:00.000Z",
    });
    const second = recordSnapshot({
      ...repositories,
      database: context.database,
      accountId: "ibkr",
      accountName: "IBKR 主账户",
      broker: "IBKR",
      accountBaseCurrency: "USD",
      snapshotDate: "2026-06-01",
      netLiquidation: "101000",
      cash: "26000",
      positionsValue: "75000",
      currency: "USD",
      now: () => "2026-06-01T16:00:00.000Z",
    });

    expect(first.id).toBe(second.id);
    expect(first.netLiquidation).toBe("100000");
    expect(second.netLiquidation).toBe("101000");
    expect(repositories.snapshots.listForAccount("ibkr")).toEqual([
      expect.objectContaining({
        accountId: "ibkr",
        snapshotDate: "2026-06-01",
        netLiquidation: "101000",
        cash: "26000",
        positionsValue: "75000",
        currency: "USD",
      }),
    ]);
    expect(repositories.audit.listFor("account_snapshot", second.id)).toEqual([
      expect.objectContaining({
        action: "SNAPSHOT_RECORDED",
        beforeJson: null,
        afterJson: expect.stringContaining('"netLiquidation":"100000"'),
      }),
      expect.objectContaining({
        action: "SNAPSHOT_UPDATED",
        beforeJson: expect.stringContaining('"netLiquidation":"100000"'),
        afterJson: expect.stringContaining('"netLiquidation":"101000"'),
      }),
    ]);
  });
});

function createRepositories(context: TestDatabase) {
  return {
    accounts: new SqliteAccountRepository(context.database),
    snapshots: new SqliteSnapshotRepository(context.database),
    audit: new SqliteAuditRepository(context.database),
  };
}
