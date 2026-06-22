import { verifyRestore } from "../src/infrastructure/storage/backup-service";

const backupPath = process.argv[2];

if (!backupPath) {
  console.error("Usage: npm exec tsx scripts/verify-restore.ts <backup.sqlite>");
  process.exitCode = 1;
} else {
  const report = verifyRestore(backupPath);
  console.log(`Integrity: ${report.integrity}`);
  console.log(`Card count: ${report.cardCount}`);
  console.log(`Verification report: ${report.reportPath}`);
  if (report.integrity !== "ok") {
    process.exitCode = 1;
  }
}
