import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import Database from "better-sqlite3";
import { openDatabase, type LocalDatabase } from "@/infrastructure/db/client";

export interface TestDatabase {
  root: string;
  client: LocalDatabase;
  database: LocalDatabase["database"];
  cleanup: () => void;
}

export interface RawTestDatabase {
  root: string;
  database: Database.Database;
  cleanup: () => void;
}

function removeTestDirectory(root: string): void {
  rmSync(root, {
    force: true,
    maxRetries: 5,
    recursive: true,
    retryDelay: 50,
  });
}

export function createTestDatabase(): TestDatabase {
  const root = mkdtempSync(path.join(tmpdir(), "trading-card-test-"));

  try {
    const client = openDatabase(root);
    let cleanedUp = false;
    let closed = false;

    return {
      root,
      client,
      database: client.database,
      cleanup() {
        if (cleanedUp) {
          return;
        }

        if (!closed) {
          client.close();
          closed = true;
        }
        removeTestDirectory(root);
        cleanedUp = true;
      },
    };
  } catch (error) {
    removeTestDirectory(root);
    throw error;
  }
}

export function createRawTestDatabase(): RawTestDatabase {
  const root = mkdtempSync(path.join(tmpdir(), "trading-card-raw-test-"));

  try {
    const database = new Database(path.join(root, "test.sqlite"));
    let cleanedUp = false;
    let closed = false;

    return {
      root,
      database,
      cleanup() {
        if (cleanedUp) {
          return;
        }

        if (!closed) {
          database.close();
          closed = true;
        }
        removeTestDirectory(root);
        cleanedUp = true;
      },
    };
  } catch (error) {
    removeTestDirectory(root);
    throw error;
  }
}
