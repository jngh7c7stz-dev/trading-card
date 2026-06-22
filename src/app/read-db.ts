import { openDatabase } from "@/infrastructure/db/client";
import { SqliteCardQuery } from "@/infrastructure/db/card-query";
import { SqliteDashboardQuery } from "@/infrastructure/db/dashboard-query";

export function withReadDatabase<T>(
  read: (context: {
    query: SqliteCardQuery;
    dashboard: SqliteDashboardQuery;
  }) => T,
): T {
  const client = openDatabase();

  try {
    return read({
      query: new SqliteCardQuery(client.database),
      dashboard: new SqliteDashboardQuery(client.database),
    });
  } finally {
    client.close();
  }
}
