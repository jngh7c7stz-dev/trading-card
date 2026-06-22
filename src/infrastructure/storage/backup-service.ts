import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type BetterSqlite3 from "better-sqlite3";
import type { DataPaths } from "./data-paths";

const requiredTables = [
  "broker_accounts",
  "securities",
  "trading_cards",
  "logic_versions",
  "conditions",
  "trades",
  "account_snapshots",
  "card_events",
  "audit_log",
  "raw_evidence",
  "drafts",
  "fx_rates",
  "market_prices",
] as const;

export interface BackupResult {
  backupPath: string;
  createdAt: string;
}

export interface RestoreReport {
  backupPath: string;
  reportPath: string;
  integrity: "ok" | "failed";
  integrityDetails: string[];
  foreignKeyViolations: Record<string, unknown>[];
  cardCount: number;
  tableCounts: Record<string, number>;
  sourceTableCounts?: Record<string, number>;
  countMismatches: {
    table: string;
    backupCount: number;
    sourceCount: number;
  }[];
}

export async function createOnlineBackup({
  database,
  paths,
  now = () => new Date().toISOString(),
}: {
  database: BetterSqlite3.Database;
  paths: DataPaths;
  now?: () => string;
}): Promise<BackupResult> {
  const createdAt = now();
  mkdirSync(paths.backups, { recursive: true });
  const backupPath = path.join(
    paths.backups,
    `trading-card-${stamp(createdAt)}.sqlite`,
  );

  await database.backup(backupPath);

  return { backupPath, createdAt };
}

export function verifyRestore(
  backupPath: string,
  options: { sourceDatabase?: BetterSqlite3.Database } = {},
): RestoreReport {
  const backup = new Database(backupPath, {
    fileMustExist: true,
    readonly: true,
  });

  try {
    const integrityDetails = backup
      .prepare<[], { integrity_check: string }>("PRAGMA integrity_check")
      .all()
      .map((row) => row.integrity_check);
    const foreignKeyViolations = backup
      .prepare<[], Record<string, unknown>>("PRAGMA foreign_key_check")
      .all();
    const tableCounts = countTables(backup, requiredTables);
    const sourceTableCounts = options.sourceDatabase
      ? countTables(options.sourceDatabase, requiredTables)
      : undefined;
    const countMismatches = sourceTableCounts
      ? mismatches(tableCounts, sourceTableCounts)
      : [];
    const ok =
      integrityDetails.length === 1 &&
      integrityDetails[0] === "ok" &&
      foreignKeyViolations.length === 0 &&
      countMismatches.length === 0;
    const report: RestoreReport = {
      backupPath,
      reportPath: `${backupPath}.verify.json`,
      integrity: ok ? "ok" : "failed",
      integrityDetails,
      foreignKeyViolations,
      cardCount: tableCounts.trading_cards ?? 0,
      tableCounts,
      sourceTableCounts,
      countMismatches,
    };

    writeFileSync(report.reportPath, `${JSON.stringify(report, null, 2)}\n`);
    return report;
  } finally {
    backup.close();
  }
}

function mismatches(
  backupCounts: Record<string, number>,
  sourceCounts: Record<string, number>,
): RestoreReport["countMismatches"] {
  return Object.entries(sourceCounts)
    .filter(([table, sourceCount]) => backupCounts[table] !== sourceCount)
    .map(([table, sourceCount]) => ({
      table,
      backupCount: backupCounts[table] ?? 0,
      sourceCount,
    }));
}

function countTables(
  database: BetterSqlite3.Database,
  tables: readonly string[],
): Record<string, number> {
  return Object.fromEntries(
    tables.map((table) => [
      table,
      (
        database
          .prepare<[], { count: number }>(`SELECT COUNT(*) AS count FROM ${table}`)
          .get() as { count: number }
      ).count,
    ]),
  );
}

function stamp(value: string): string {
  return value.replace(/[:.]/g, "-");
}
