import { defineConfig } from "@playwright/test";
import path from "node:path";

const dataDir = path.resolve(".tmp/e2e-data");

export default defineConfig({
  testDir: "./tests/e2e",
  globalSetup: "./tests/e2e/global-setup.ts",
  use: {
    baseURL: "http://127.0.0.1:3000",
  },
  webServer: {
    command: "npm run dev -- --port 3000",
    url: "http://127.0.0.1:3000",
    reuseExistingServer: false,
    env: {
      ...process.env,
      TRADING_CARD_DATA_DIR: dataDir,
    },
  },
});
