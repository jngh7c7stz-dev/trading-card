import { openDatabase } from "@/infrastructure/db/client";
import { SqliteCardQuery } from "@/infrastructure/db/card-query";

export function withReadDatabase<T>(
  read: (context: { query: SqliteCardQuery }) => T,
): T {
  const client = openDatabase();

  try {
    return read({ query: new SqliteCardQuery(client.database) });
  } finally {
    client.close();
  }
}
