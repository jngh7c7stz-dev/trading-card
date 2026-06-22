import type Database from "better-sqlite3";
import type {
  NewAccountSnapshotRecord,
  SnapshotRepository,
} from "@/application/ports";
import type { AccountSnapshot } from "@/domain/card";

interface SnapshotRow {
  id: string;
  account_id: string;
  snapshot_date: string;
  net_liquidation: string;
  cash: string;
  positions_value: string;
  currency: string;
  created_at: string;
}

export class SqliteSnapshotRepository implements SnapshotRepository {
  constructor(private readonly database: Database.Database) {}

  getForAccountDate(
    accountId: string,
    snapshotDate: string,
  ): AccountSnapshot | null {
    const row = this.database
      .prepare<[string, string], SnapshotRow>(
        `SELECT
          id,
          account_id,
          snapshot_date,
          net_liquidation,
          cash,
          positions_value,
          currency,
          created_at
         FROM account_snapshots
         WHERE account_id = ?
           AND snapshot_date = ?`,
      )
      .get(accountId, snapshotDate);

    return row ? mapSnapshot(row) : null;
  }

  upsert(input: NewAccountSnapshotRecord): AccountSnapshot {
    this.database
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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
        ON CONFLICT(account_id, snapshot_date) DO UPDATE SET
          net_liquidation = excluded.net_liquidation,
          cash = excluded.cash,
          positions_value = excluded.positions_value,
          currency = excluded.currency`,
      )
      .run(
        input.id,
        input.accountId,
        input.snapshotDate,
        input.netLiquidation,
        input.cash,
        input.positionsValue,
        input.currency,
        input.createdAt,
      );

    const snapshot = this.getForAccountDate(input.accountId, input.snapshotDate);
    if (!snapshot) {
      throw new Error("failed to record account snapshot");
    }
    return snapshot;
  }

  listForAccount(accountId: string): AccountSnapshot[] {
    return this.database
      .prepare<[string], SnapshotRow>(
        `SELECT
          id,
          account_id,
          snapshot_date,
          net_liquidation,
          cash,
          positions_value,
          currency,
          created_at
         FROM account_snapshots
         WHERE account_id = ?
         ORDER BY snapshot_date, rowid`,
      )
      .all(accountId)
      .map(mapSnapshot);
  }
}

function mapSnapshot(row: SnapshotRow): AccountSnapshot {
  return {
    id: row.id,
    accountId: row.account_id,
    snapshotDate: row.snapshot_date,
    netLiquidation: row.net_liquidation,
    cash: row.cash,
    positionsValue: row.positions_value,
    currency: row.currency,
    createdAt: row.created_at,
  };
}
