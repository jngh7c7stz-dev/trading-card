import { createHash } from "node:crypto";
import {
  cp,
  mkdir,
  readdir,
  readFile,
  rename,
  rm,
  writeFile,
} from "node:fs/promises";
import { existsSync, statSync } from "node:fs";
import path from "node:path";
import Database from "better-sqlite3";
import type BetterSqlite3 from "better-sqlite3";
import type { DataPaths } from "./data-paths";

const exportedTables = [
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

const csvTables = [
  "trading_cards",
  "trades",
  "account_snapshots",
  "conditions",
] as const;

export interface ExportManifest {
  formatVersion: 1;
  createdAt: string;
  appVersion: string;
  tables: { name: string; count: number; jsonFile: string; sha256: string }[];
  files: { path: string; sha256: string }[];
}

export interface ExportArchive {
  exportPath: string;
  manifest: ExportManifest;
  data: Record<string, Record<string, unknown>[]>;
}

export async function exportAll({
  database,
  paths,
  now = () => new Date().toISOString(),
  appVersion = "local",
}: {
  database: BetterSqlite3.Database;
  paths: DataPaths;
  now?: () => string;
  appVersion?: string;
}): Promise<ExportArchive> {
  const createdAt = now();
  const exportName = nextExportName(paths.exports, stamp(createdAt));
  const tmpPath = path.join(paths.exports, `${exportName}.tmp`);
  const exportPath = path.join(paths.exports, exportName);

  await rm(tmpPath, { force: true, recursive: true });
  await mkdir(tmpPath, { recursive: true });
  const snapshotPath = path.join(tmpPath, "export-source.sqlite");
  await database.backup(snapshotPath);
  const snapshot = new Database(snapshotPath, {
    fileMustExist: true,
    readonly: true,
  });

  const data: Record<string, Record<string, unknown>[]> = {};
  const manifest: ExportManifest = {
    formatVersion: 1,
    createdAt,
    appVersion,
    tables: [],
    files: [],
  };

  try {
    for (const table of exportedTables) {
      const rows = snapshot
        .prepare<[], Record<string, unknown>>(`SELECT * FROM ${table} ORDER BY rowid`)
        .all();
      data[table] = rows;
      const jsonFile = `${table}.json`;
      await writeJson(path.join(tmpPath, jsonFile), rows);
      manifest.tables.push({
        name: table,
        count: rows.length,
        jsonFile,
        sha256: await sha256File(path.join(tmpPath, jsonFile)),
      });
    }
  } finally {
    snapshot.close();
    await rm(snapshotPath, { force: true });
  }

  for (const table of csvTables) {
    const csvFile = `${table}.csv`;
    await writeFile(path.join(tmpPath, csvFile), toCsv(data[table]), "utf8");
    manifest.files.push({
      path: csvFile,
      sha256: await sha256File(path.join(tmpPath, csvFile)),
    });
  }

  if (existsSync(paths.attachments)) {
    const attachmentsTarget = path.join(tmpPath, "attachments");
    await cp(paths.attachments, attachmentsTarget, { recursive: true });
    for (const filePath of await listFiles(attachmentsTarget)) {
      const relativePath = normalizeManifestPath(path.relative(tmpPath, filePath));
      manifest.files.push({
        path: relativePath,
        sha256: await sha256File(filePath),
      });
    }
  }

  await writeJson(path.join(tmpPath, "manifest.json"), manifest);
  await rename(tmpPath, exportPath);

  return { exportPath, manifest, data };
}

function stamp(value: string): string {
  return value.replace(/[:.]/g, "-");
}

function nextExportName(root: string, stampedAt: string): string {
  const base = `trading-card-export-${stampedAt}`;
  let candidate = base;
  let suffix = 1;

  while (existsSync(path.join(root, candidate))) {
    suffix += 1;
    candidate = `${base}-${suffix}`;
  }

  return candidate;
}

async function writeJson(filePath: string, value: unknown): Promise<void> {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function sha256File(filePath: string): Promise<string> {
  return createHash("sha256").update(await readFile(filePath)).digest("hex");
}

function toCsv(rows: Record<string, unknown>[]): string {
  if (rows.length === 0) {
    return "";
  }

  const headers = Object.keys(rows[0]);
  const lines = [
    headers.join(","),
    ...rows.map((row) =>
      headers.map((header) => csvCell(row[header])).join(","),
    ),
  ];
  return `${lines.join("\n")}\n`;
}

function csvCell(value: unknown): string {
  const text = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

async function listFiles(root: string): Promise<string[]> {
  const entries = await readdir(root);
  const files: string[] = [];

  for (const entry of entries) {
    const fullPath = path.join(root, entry);
    if (statSync(fullPath).isDirectory()) {
      files.push(...(await listFiles(fullPath)));
    } else {
      files.push(fullPath);
    }
  }

  return files.sort();
}

function normalizeManifestPath(value: string): string {
  return value.split(path.sep).join("/");
}
