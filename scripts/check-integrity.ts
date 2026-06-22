import { openExistingDatabase } from "../src/infrastructure/db/existing-client";
import { checkIntegrity } from "../src/infrastructure/storage/integrity-service";

const client = openExistingDatabase({ readonly: true });

try {
  const report = checkIntegrity(client.database);
  console.log(`Integrity: ${report.integrity}`);
  for (const detail of report.details) {
    console.log(detail);
  }
  if (report.integrity !== "ok") {
    process.exitCode = 1;
  }
} finally {
  client.close();
}
