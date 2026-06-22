import { openExistingDatabase } from "../src/infrastructure/db/existing-client";
import {
  createOnlineBackup,
  verifyRestore,
} from "../src/infrastructure/storage/backup-service";

async function main() {
  const client = openExistingDatabase({ readonly: true });
  try {
    const backup = await createOnlineBackup({
      database: client.database,
      paths: client.paths,
    });
    const report = verifyRestore(backup.backupPath, {
      sourceDatabase: client.database,
    });
    console.log(`Backup created: ${backup.backupPath}`);
    console.log(`Integrity: ${report.integrity}`);
    console.log(`Verification report: ${report.reportPath}`);
    if (report.integrity !== "ok") {
      process.exitCode = 1;
    }
  } finally {
    client.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
