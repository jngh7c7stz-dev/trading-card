import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type Database from "better-sqlite3";

interface MigrationDefinition {
  version: string;
  filename: string;
}

export interface MigrationResult {
  applied: string[];
  current: string[];
}

const migrations: readonly MigrationDefinition[] = [
  {
    version: "001_initial",
    filename: "001_initial.sql",
  },
];

function resolveMigrationPath(filename: string): string {
  const candidates = [
    fileURLToPath(new URL(`./migrations/${filename}`, import.meta.url)),
    path.join(
      process.cwd(),
      "src",
      "infrastructure",
      "db",
      "migrations",
      filename,
    ),
    path.join(process.cwd(), "migrations", filename),
  ];
  const migrationPath = candidates.find((candidate) => existsSync(candidate));

  if (!migrationPath) {
    throw new Error(
      `Unable to locate migration ${filename}. Checked: ${candidates.join(", ")}`,
    );
  }

  return migrationPath;
}

function loadMigrationSql(migration: MigrationDefinition): string {
  return readFileSync(resolveMigrationPath(migration.filename), "utf8");
}

function ensureMigrationTable(database: Database.Database): void {
  database.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version TEXT PRIMARY KEY CHECK (length(trim(version)) > 0),
      applied_at TEXT NOT NULL CHECK (length(trim(applied_at)) > 0)
    );
  `);
}

function getAppliedVersions(database: Database.Database): string[] {
  return database
    .prepare<[], { version: string }>(
      "SELECT version FROM schema_migrations ORDER BY version",
    )
    .all()
    .map(({ version }) => version);
}

export function migrateDatabase(database: Database.Database): MigrationResult {
  ensureMigrationTable(database);

  const applied: string[] = [];
  const previouslyApplied = new Set(getAppliedVersions(database));

  for (const migration of migrations) {
    if (previouslyApplied.has(migration.version)) {
      continue;
    }

    const sql = loadMigrationSql(migration);
    const applyMigration = database.transaction(() => {
      const existing = database
        .prepare<[string], { version: string }>(
          "SELECT version FROM schema_migrations WHERE version = ?",
        )
        .get(migration.version);

      if (existing) {
        return false;
      }

      database.exec(sql);
      database
        .prepare<[string, string]>(
          "INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)",
        )
        .run(migration.version, new Date().toISOString());

      return true;
    });

    if (applyMigration.immediate()) {
      applied.push(migration.version);
    }
  }

  return {
    applied,
    current: getAppliedVersions(database),
  };
}
