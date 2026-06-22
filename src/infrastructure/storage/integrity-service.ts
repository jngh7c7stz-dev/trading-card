import type Database from "better-sqlite3";

export interface IntegrityReport {
  integrity: "ok" | "failed";
  details: string[];
}

export function checkIntegrity(database: Database.Database): IntegrityReport {
  const rows = database
    .prepare<[], { integrity_check: string }>("PRAGMA integrity_check")
    .all()
    .map((row) => row.integrity_check);

  return {
    integrity: rows.length === 1 && rows[0] === "ok" ? "ok" : "failed",
    details: rows,
  };
}
