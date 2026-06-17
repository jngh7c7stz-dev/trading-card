import type Database from "better-sqlite3";
import type {
  ConditionRepository,
  NewConditionRecord,
} from "@/application/ports";
import type {
  Condition,
  ConditionCategory,
  ConditionStatus,
} from "@/domain/card";

interface ConditionRow {
  id: string;
  card_id: string;
  logic_version_id: string;
  category: ConditionCategory;
  description: string;
  status: ConditionStatus;
  evidence: string | null;
  created_at: string;
  updated_at: string;
}

export class SqliteConditionRepository implements ConditionRepository {
  constructor(private readonly database: Database.Database) {}

  create(input: NewConditionRecord): Condition {
    this.database
      .prepare(
        `INSERT INTO conditions (
          id,
          card_id,
          logic_version_id,
          category,
          description,
          status,
          evidence,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.cardId,
        input.logicVersionId,
        input.category,
        input.description,
        input.status,
        input.evidence,
        input.createdAt,
        input.updatedAt,
      );

    const condition = this.get(input.id);
    if (!condition) {
      throw new Error("failed to create condition");
    }
    return condition;
  }

  get(id: string): Condition | null {
    const row = this.database
      .prepare<[string], ConditionRow>(
        `SELECT
          id,
          card_id,
          logic_version_id,
          category,
          description,
          status,
          evidence,
          created_at,
          updated_at
         FROM conditions
         WHERE id = ?`,
      )
      .get(id);

    return row ? mapCondition(row) : null;
  }

  updateStatus(
    id: string,
    status: ConditionStatus,
    evidence: string | null,
    updatedAt: string,
  ): Condition {
    const result = this.database
      .prepare(
        `UPDATE conditions
         SET status = ?,
             evidence = ?,
             updated_at = ?
         WHERE id = ?`,
      )
      .run(status, evidence, updatedAt, id);

    if (result.changes === 0) {
      throw new Error("condition not found");
    }

    const condition = this.get(id);
    if (!condition) {
      throw new Error("condition not found");
    }
    return condition;
  }

  listForCard(cardId: string): Condition[] {
    return this.database
      .prepare<[string], ConditionRow>(
        `SELECT
          id,
          card_id,
          logic_version_id,
          category,
          description,
          status,
          evidence,
          created_at,
          updated_at
         FROM conditions
         WHERE card_id = ?
         ORDER BY rowid`,
      )
      .all(cardId)
      .map(mapCondition);
  }
}

function mapCondition(row: ConditionRow): Condition {
  return {
    id: row.id,
    cardId: row.card_id,
    logicVersionId: row.logic_version_id,
    category: row.category,
    description: row.description,
    status: row.status,
    evidence: row.evidence,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}
