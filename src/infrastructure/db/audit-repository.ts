import type Database from "better-sqlite3";
import type {
  AuditRepository,
  EventRepository,
  NewAuditEntry,
  NewCardEvent,
} from "@/application/ports";
import type { AuditEntry, CardEvent } from "@/domain/card";

interface AuditRow {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  before_json: string | null;
  after_json: string | null;
  occurred_at: string;
}

export class SqliteEventRepository implements EventRepository {
  constructor(private readonly database: Database.Database) {}

  append(input: NewCardEvent): CardEvent {
    this.database
      .prepare(
        `INSERT INTO card_events (
          id, card_id, kind, occurred_at, recorded_at, summary, payload_json
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.cardId,
        input.kind,
        input.occurredAt,
        input.recordedAt,
        input.summary,
        input.payloadJson,
      );

    return {
      id: input.id,
      cardId: input.cardId,
      kind: input.kind,
      occurredAt: input.occurredAt,
      recordedAt: input.recordedAt,
      summary: input.summary,
      payloadJson: input.payloadJson,
    };
  }
}

export class SqliteAuditRepository implements AuditRepository {
  constructor(private readonly database: Database.Database) {}

  append(entry: NewAuditEntry): AuditEntry {
    this.database
      .prepare(
        `INSERT INTO audit_log (
          id,
          entity_type,
          entity_id,
          action,
          before_json,
          after_json,
          occurred_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        entry.id,
        entry.entityType,
        entry.entityId,
        entry.action,
        entry.beforeJson,
        entry.afterJson,
        entry.occurredAt,
      );

    return {
      id: entry.id,
      entityType: entry.entityType,
      entityId: entry.entityId,
      action: entry.action,
      beforeJson: entry.beforeJson,
      afterJson: entry.afterJson,
      occurredAt: entry.occurredAt,
    };
  }

  listFor(entityType: string, entityId: string): AuditEntry[] {
    return this.database
      .prepare<[string, string], AuditRow>(
        `SELECT
          id,
          entity_type,
          entity_id,
          action,
          before_json,
          after_json,
          occurred_at
         FROM audit_log
         WHERE entity_type = ? AND entity_id = ?
         ORDER BY rowid`,
      )
      .all(entityType, entityId)
      .map((row) => ({
        id: row.id,
        entityType: row.entity_type,
        entityId: row.entity_id,
        action: row.action,
        beforeJson: row.before_json,
        afterJson: row.after_json,
        occurredAt: row.occurred_at,
      }));
  }
}
