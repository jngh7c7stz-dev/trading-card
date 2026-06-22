import { openExistingDatabase } from "../src/infrastructure/db/existing-client";
import { exportAll } from "../src/infrastructure/storage/export-service";

async function main() {
  const client = openExistingDatabase({ readonly: true });
  try {
    const archive = await exportAll({
      database: client.database,
      paths: client.paths,
      appVersion: process.env.npm_package_version ?? "local",
    });
    console.log(`Export created: ${archive.exportPath}`);
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
