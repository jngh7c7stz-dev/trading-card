import { homedir } from "node:os";
import path from "node:path";

export interface DataPaths {
  root: string;
  database: string;
  attachments: string;
  backups: string;
  exports: string;
}

export function resolveDataPaths(
  override = process.env.TRADING_CARD_DATA_DIR,
): DataPaths {
  let root: string;

  if (override === undefined) {
    root = path.resolve(
      homedir(),
      "Library",
      "Application Support",
      "TradingCard",
    );
  } else {
    const trimmedOverride = override.trim();

    if (trimmedOverride.length === 0) {
      throw new Error("TRADING_CARD_DATA_DIR must not be empty.");
    }

    root = path.resolve(trimmedOverride);
  }

  return {
    root,
    database: path.join(root, "trading-card.sqlite"),
    attachments: path.join(root, "attachments"),
    backups: path.join(root, "backups"),
    exports: path.join(root, "exports"),
  };
}
