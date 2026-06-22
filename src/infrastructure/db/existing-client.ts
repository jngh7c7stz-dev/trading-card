import { mkdirSync } from "node:fs";
import Database from "better-sqlite3";
import { resolveDataPaths, type DataPaths } from "@/infrastructure/storage/data-paths";

export interface ExistingDatabase {
  readonly paths: DataPaths;
  readonly database: Database.Database;
  close(): void;
}

export function openExistingDatabase({
  readonly = false,
}: {
  readonly?: boolean;
} = {}): ExistingDatabase {
  const paths = resolveDataPaths();
  mkdirSync(paths.backups, { recursive: true });
  mkdirSync(paths.exports, { recursive: true });

  const database = new Database(paths.database, {
    fileMustExist: true,
    readonly,
    timeout: 5_000,
  });
  let closed = false;

  database.pragma("busy_timeout = 5000");
  database.pragma("foreign_keys = ON");

  return {
    paths,
    database,
    close() {
      if (closed) {
        return;
      }
      closed = true;
      database.close();
    },
  };
}
