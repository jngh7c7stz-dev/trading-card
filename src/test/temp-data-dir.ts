import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { openDatabase, type LocalDatabase } from "@/infrastructure/db/client";

export interface TestDatabase {
  client: LocalDatabase;
  database: LocalDatabase["database"];
  cleanup: () => void;
}

export function createTestDatabase(): TestDatabase {
  const root = mkdtempSync(path.join(tmpdir(), "trading-card-test-"));

  try {
    const client = openDatabase(root);
    let cleanedUp = false;

    return {
      client,
      database: client.database,
      cleanup() {
        if (cleanedUp) {
          return;
        }

        cleanedUp = true;
        client.close();
        rmSync(root, { force: true, recursive: true });
      },
    };
  } catch (error) {
    rmSync(root, { force: true, recursive: true });
    throw error;
  }
}
