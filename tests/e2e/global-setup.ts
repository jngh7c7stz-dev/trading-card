import fs from "node:fs/promises";
import path from "node:path";

export const e2eDataDir = path.resolve(".tmp/e2e-data");

export default async function globalSetup() {
  await fs.rm(e2eDataDir, { force: true, recursive: true });
  await fs.mkdir(e2eDataDir, { recursive: true });
}
