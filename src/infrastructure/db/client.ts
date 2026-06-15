import { mkdirSync } from "node:fs";
import Database from "better-sqlite3";
import {
  resolveDataPaths,
  type DataPaths,
} from "@/infrastructure/storage/data-paths";
import { migrateDatabase } from "./migrate";

export interface LocalDatabase {
  readonly paths: DataPaths;
  readonly database: Database.Database;
  readonly migrationVersions: readonly string[];
  close(): void;
}

function createManagedDirectories(paths: DataPaths): void {
  for (const directory of [
    paths.root,
    paths.attachments,
    paths.backups,
    paths.exports,
  ]) {
    mkdirSync(directory, { recursive: true });
  }
}

export function openDatabase(dataDirectory?: string): LocalDatabase {
  const paths = resolveDataPaths(dataDirectory);
  createManagedDirectories(paths);

  const database = new Database(paths.database, { timeout: 5_000 });

  try {
    database.pragma("busy_timeout = 5000");
    database.pragma("foreign_keys = ON");
    database.pragma("journal_mode = WAL");
    database.pragma("synchronous = FULL");

    const migrationResult = migrateDatabase(database);
    let closed = false;

    return {
      paths,
      database,
      migrationVersions: migrationResult.current,
      close() {
        if (closed) {
          return;
        }

        closed = true;
        database.close();
      },
    };
  } catch (error) {
    database.close();
    throw error;
  }
}
