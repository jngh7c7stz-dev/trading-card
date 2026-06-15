// @vitest-environment node

import path from "node:path";
import { describe, expect, it } from "vitest";
import { resolveDataPaths } from "./data-paths";

describe("resolveDataPaths", () => {
  it("resolves the database and managed directories beneath an override root", () => {
    const root = "/tmp/trading-card-test";

    expect(resolveDataPaths(root)).toEqual({
      root,
      database: path.join(root, "trading-card.sqlite"),
      attachments: path.join(root, "attachments"),
      backups: path.join(root, "backups"),
      exports: path.join(root, "exports"),
    });
  });
});
