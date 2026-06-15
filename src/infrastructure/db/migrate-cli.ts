import { loadEnvConfig } from "@next/env";
import {
  openDatabase as openLocalDatabase,
  type LocalDatabase,
} from "./client";

interface MigrationCliOptions {
  projectDirectory: string;
  openDatabase?: (dataDirectory?: string) => LocalDatabase;
  stdout?: (message: string) => void;
  stderr?: (message: string) => void;
}

function formatError(error: unknown): string {
  return error instanceof Error
    ? `${error.name}: ${error.message}`
    : String(error);
}

export function runMigrationCli({
  projectDirectory,
  openDatabase = openLocalDatabase,
  stdout = console.log,
  stderr = console.error,
}: MigrationCliOptions): number {
  let client: LocalDatabase | undefined;
  let exitCode = 0;

  try {
    loadEnvConfig(
      projectDirectory,
      process.env.NODE_ENV === "development",
      {
        info: stdout,
        error: (...messages: unknown[]) =>
          stderr(messages.map(formatError).join(" ")),
      },
      true,
    );

    client = openDatabase(process.env.TRADING_CARD_DATA_DIR);
    stdout(`Database: ${client.paths.database}`);
    stdout(`Migrations: ${client.migrationVersions.join(", ")}`);
  } catch (error) {
    stderr(`Database migration failed. ${formatError(error)}`);
    exitCode = 1;
  } finally {
    try {
      client?.close();
    } catch (error) {
      stderr(`Failed to close database. ${formatError(error)}`);
      exitCode = 1;
    }
  }

  return exitCode;
}
