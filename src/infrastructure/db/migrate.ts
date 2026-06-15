import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type Database from "better-sqlite3";

export interface MigrationDefinition {
  version: string;
  loadSql: () => string;
}

export interface MigrationResult {
  applied: string[];
  current: string[];
}

const moduleDirectory = path.dirname(fileURLToPath(import.meta.url));

function resolveMigrationPath(filename: string): string {
  const candidates = [path.join(moduleDirectory, "migrations", filename)];
  let ancestor = moduleDirectory;

  while (true) {
    candidates.push(
      path.join(
        ancestor,
        "src",
        "infrastructure",
        "db",
        "migrations",
        filename,
      ),
    );

    const parent = path.dirname(ancestor);
    if (parent === ancestor) {
      break;
    }
    ancestor = parent;
  }

  const migrationPath = candidates.find((candidate) => existsSync(candidate));

  if (!migrationPath) {
    throw new Error(
      `Unable to locate migration ${filename} relative to ${moduleDirectory}.`,
    );
  }

  return migrationPath;
}

function loadMigrationSql(filename: string): string {
  return readFileSync(resolveMigrationPath(filename), "utf8");
}

const migrationManifest: readonly MigrationDefinition[] = [
  {
    version: "001_initial",
    loadSql: () => loadMigrationSql("001_initial.sql"),
  },
];

function validateManifest(
  manifest: readonly MigrationDefinition[],
): void {
  const versions = new Set<string>();
  let previousVersion: string | undefined;

  for (const migration of manifest) {
    const trimmedVersion = migration.version.trim();

    if (trimmedVersion.length === 0) {
      throw new Error("Migration versions must not be empty.");
    }
    if (trimmedVersion !== migration.version) {
      throw new Error(
        `Migration version must not contain surrounding whitespace: ${migration.version}.`,
      );
    }
    if (versions.has(migration.version)) {
      throw new Error(`Duplicate migration version: ${migration.version}.`);
    }
    if (
      previousVersion !== undefined &&
      migration.version <= previousVersion
    ) {
      throw new Error(
        `Migration manifest is not ordered: ${migration.version} follows ${previousVersion}.`,
      );
    }

    versions.add(migration.version);
    previousVersion = migration.version;
  }
}

function migrationTableExists(database: Database.Database): boolean {
  return (
    database
      .prepare<[], { present: number }>(
        `SELECT 1 AS present
         FROM sqlite_master
         WHERE type = 'table' AND name = 'schema_migrations'`,
      )
      .get() !== undefined
  );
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
  if (!migrationTableExists(database)) {
    return [];
  }

  return database
    .prepare<[], { version: string }>(
      "SELECT version FROM schema_migrations ORDER BY rowid",
    )
    .all()
    .map(({ version }) => version);
}

function validateAppliedHistory(
  appliedVersions: readonly string[],
  manifest: readonly MigrationDefinition[],
): void {
  for (const [index, appliedVersion] of appliedVersions.entries()) {
    const expectedVersion = manifest[index]?.version;

    if (appliedVersion !== expectedVersion) {
      throw new Error(
        `Incompatible migration history at position ${index + 1}: ` +
          `expected ${expectedVersion ?? "no further migration"}, ` +
          `found ${appliedVersion}.`,
      );
    }
  }
}

export function migrateDatabase(
  database: Database.Database,
  manifest: readonly MigrationDefinition[] = migrationManifest,
): MigrationResult {
  validateManifest(manifest);

  const initialHistory = getAppliedVersions(database);
  validateAppliedHistory(initialHistory, manifest);
  ensureMigrationTable(database);

  const applied: string[] = [];

  for (
    let migrationIndex = initialHistory.length;
    migrationIndex < manifest.length;
    migrationIndex += 1
  ) {
    const migration = manifest[migrationIndex];
    const sql = migration.loadSql();
    const applyMigration = database.transaction(() => {
      const currentHistory = getAppliedVersions(database);
      validateAppliedHistory(currentHistory, manifest);

      if (currentHistory.length > migrationIndex) {
        return false;
      }
      if (currentHistory.length !== migrationIndex) {
        throw new Error(
          `Migration history changed while applying ${migration.version}.`,
        );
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

  const current = getAppliedVersions(database);
  validateAppliedHistory(current, manifest);

  return {
    applied,
    current,
  };
}
