// @vitest-environment node

import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { resolveDataPaths } from "./data-paths";

const originalDataDirectory = process.env.TRADING_CARD_DATA_DIR;

afterEach(() => {
  if (originalDataDirectory === undefined) {
    delete process.env.TRADING_CARD_DATA_DIR;
  } else {
    process.env.TRADING_CARD_DATA_DIR = originalDataDirectory;
  }
});

describe("resolveDataPaths", () => {
  it("resolves the database and managed directories beneath an override root", () => {
    const root = "/tmp/trading-card-test";
    const resolvedRoot = path.resolve(root);

    expect(resolveDataPaths(root)).toEqual({
      root: resolvedRoot,
      database: path.join(resolvedRoot, "trading-card.sqlite"),
      attachments: path.join(resolvedRoot, "attachments"),
      backups: path.join(resolvedRoot, "backups"),
      exports: path.join(resolvedRoot, "exports"),
    });
  });

  it("trims and resolves a relative override to a stable absolute root", () => {
    const relativeRoot = path.join(".", "relative", "trading-card-data");

    expect(resolveDataPaths(`  ${relativeRoot}  `).root).toBe(
      path.resolve(relativeRoot),
    );
  });

  it("resolves environment and explicit overrides identically", () => {
    const override = path.join(".", "environment-data");
    process.env.TRADING_CARD_DATA_DIR = ` ${override} `;

    expect(resolveDataPaths()).toEqual(resolveDataPaths(override));
  });

  it("rejects empty explicit or environment overrides", () => {
    expect(() => resolveDataPaths("   ")).toThrow(/must not be empty/i);

    process.env.TRADING_CARD_DATA_DIR = "\t";
    expect(() => resolveDataPaths()).toThrow(/must not be empty/i);
  });
});
