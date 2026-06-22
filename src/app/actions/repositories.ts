import { openDatabase } from "@/infrastructure/db/client";
import {
  SqliteAuditRepository,
  SqliteEventRepository,
} from "@/infrastructure/db/audit-repository";
import {
  SqliteCardRepository,
  SqliteLogicRepository,
  SqliteSecurityRepository,
} from "@/infrastructure/db/card-repository";
import { SqliteConditionRepository } from "@/infrastructure/db/condition-repository";
import {
  SqliteAccountRepository,
  SqliteTradeRepository,
} from "@/infrastructure/db/trade-repository";
import { SqliteSnapshotRepository } from "@/infrastructure/db/snapshot-repository";

export function withActionDatabase<T>(
  run: (
    context: ReturnType<typeof createActionRepositories>,
  ) => T,
): T {
  const client = openDatabase();

  try {
    return run(createActionRepositories(client.database));
  } finally {
    client.close();
  }
}

function createActionRepositories(
  database: ReturnType<typeof openDatabase>["database"],
) {
  return {
    database,
    cards: new SqliteCardRepository(database),
    logic: new SqliteLogicRepository(database),
    securities: new SqliteSecurityRepository(database),
    conditions: new SqliteConditionRepository(database),
    accounts: new SqliteAccountRepository(database),
    trades: new SqliteTradeRepository(database),
    snapshots: new SqliteSnapshotRepository(database),
    events: new SqliteEventRepository(database),
    audit: new SqliteAuditRepository(database),
  };
}
