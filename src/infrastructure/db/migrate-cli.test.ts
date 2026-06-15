// @vitest-environment node

import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "./client";
import { runMigrationCli } from "./migrate-cli";

const originalDataDirectory = process.env.TRADING_CARD_DATA_DIR;
const originalNodeEnv = process.env.NODE_ENV;
const mutableEnvironment = process.env as Record<string, string | undefined>;

afterEach(() => {
  if (originalDataDirectory === undefined) {
    delete process.env.TRADING_CARD_DATA_DIR;
  } else {
    process.env.TRADING_CARD_DATA_DIR = originalDataDirectory;
  }

  if (originalNodeEnv === undefined) {
    delete mutableEnvironment.NODE_ENV;
  } else {
    mutableEnvironment.NODE_ENV = originalNodeEnv;
  }
});

describe("runMigrationCli", () => {
  it("loads .env.local from the configured project before opening the database", () => {
    const projectDirectory = mkdtempSync(
      path.join(tmpdir(), "trading-card-cli-project-"),
    );
    const configuredDataDirectory = path.join(
      projectDirectory,
      "configured-data",
    );
    const openedDirectories: Array<string | undefined> = [];
    const output: string[] = [];

    writeFileSync(
      path.join(projectDirectory, ".env.local"),
      `TRADING_CARD_DATA_DIR=${configuredDataDirectory.replaceAll("\\", "/")}\n`,
      "utf8",
    );
    delete process.env.TRADING_CARD_DATA_DIR;
    mutableEnvironment.NODE_ENV = "production";

    try {
      const exitCode = runMigrationCli({
        projectDirectory,
        openDatabase(dataDirectory) {
          openedDirectories.push(dataDirectory);
          return openDatabase(dataDirectory);
        },
        stdout: (message) => output.push(message),
      });

      expect(exitCode).toBe(0);
      expect(openedDirectories).toHaveLength(1);
      expect(path.resolve(openedDirectories[0] ?? "")).toBe(
        configuredDataDirectory,
      );
      expect(
        existsSync(path.join(configuredDataDirectory, "trading-card.sqlite")),
      ).toBe(true);
      expect(output).toContain(
        `Database: ${path.join(configuredDataDirectory, "trading-card.sqlite")}`,
      );
    } finally {
      rmSync(projectDirectory, {
        force: true,
        maxRetries: 5,
        recursive: true,
        retryDelay: 50,
      });
    }
  });

  it("returns a nonzero exit code when migration startup fails", () => {
    const projectDirectory = mkdtempSync(
      path.join(tmpdir(), "trading-card-cli-failure-"),
    );
    const errors: string[] = [];

    try {
      expect(
        runMigrationCli({
          projectDirectory,
          openDatabase() {
            throw new Error("forced CLI failure");
          },
          stderr: (message) => errors.push(message),
        }),
      ).toBe(1);
      expect(errors.join("\n")).toContain("forced CLI failure");
    } finally {
      rmSync(projectDirectory, {
        force: true,
        maxRetries: 5,
        recursive: true,
        retryDelay: 50,
      });
    }
  });
});
