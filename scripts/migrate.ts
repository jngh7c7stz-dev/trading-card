import { openDatabase, type LocalDatabase } from "../src/infrastructure/db/client";

let client: LocalDatabase | undefined;

try {
  client = openDatabase();
  console.log(`Database: ${client.paths.database}`);
  console.log(`Migrations: ${client.migrationVersions.join(", ")}`);
} catch (error) {
  console.error("Database migration failed.", error);
  process.exitCode = 1;
} finally {
  client?.close();
}
