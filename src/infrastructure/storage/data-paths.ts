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
  const root =
    override && override.trim().length > 0
      ? override
      : path.join(
          homedir(),
          "Library",
          "Application Support",
          "TradingCard",
        );

  return {
    root,
    database: path.join(root, "trading-card.sqlite"),
    attachments: path.join(root, "attachments"),
    backups: path.join(root, "backups"),
    exports: path.join(root, "exports"),
  };
}
