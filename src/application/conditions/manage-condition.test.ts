// @vitest-environment node

import { afterEach, describe, expect, it } from "vitest";
import type { Database } from "better-sqlite3";
import type { AuditRepository, NewAuditEntry } from "@/application/ports";
import { createCard } from "@/application/cards/create-card";
import {
  confirmConditionStatus,
  createCondition,
  rejectConditionSuggestion,
  suggestConditionStatus,
} from "@/application/conditions/manage-condition";
import { SqliteAuditRepository } from "@/infrastructure/db/audit-repository";
import {
  SqliteCardRepository,
  SqliteLogicRepository,
  SqliteSecurityRepository,
} from "@/infrastructure/db/card-repository";
import { SqliteConditionRepository } from "@/infrastructure/db/condition-repository";
import { SqliteEventRepository } from "@/infrastructure/db/event-repository";
import { createTestDatabase, type TestDatabase } from "@/test/temp-data-dir";

const FIXED_NOW = "2026-06-17T08:09:10.111Z";

class FailingAuditRepository implements AuditRepository {
  append(entry: NewAuditEntry): never {
    void entry;
    throw new Error("audit failure");
  }

  listFor() {
    return [];
  }
}

function rowCount(database: Database, table: string): number {
  return (
    database
      .prepare(`SELECT COUNT(*) AS count FROM ${table}`)
      .get() as { count: number }
  ).count;
}

function createRepositories(database: Database) {
  return {
    cards: new SqliteCardRepository(database),
    logic: new SqliteLogicRepository(database),
    securities: new SqliteSecurityRepository(database),
    conditions: new SqliteConditionRepository(database),
    events: new SqliteEventRepository(database),
    audit: new SqliteAuditRepository(database),
  };
}

function seedCard(database: Database) {
  const repositories = createRepositories(database);

  return createCard({
    database,
    symbol: "AAPL",
    securityName: "Apple Inc.",
    market: "US",
    exchangeTimezone: "America/New_York",
    currency: "USD",
    tradeType: "FUNDAMENTAL",
    openedTradeDate: "2026-06-12",
    coreThesis: "Services growth plus buybacks keep compounding free cash flow.",
    pricedIn: "Market expects iPhone demand normalization.",
    potentialSurprise: "Services margin expansion remains underappreciated.",
    changeReason: "Initial thesis capture.",
    effectiveAt: "2026-06-12T13:30:00.000Z",
    previousCardId: null,
    ...repositories,
    now: () => FIXED_NOW,
  });
}

let testDatabase: TestDatabase | undefined;

afterEach(() => {
  testDatabase?.cleanup();
  testDatabase = undefined;
});

describe("manageCondition", () => {
  it("records an LLM suggestion without changing the confirmed condition status", () => {
    const result = suggestConditionStatus({
      currentStatus: "NOT_TRIGGERED",
      suggestedStatus: "NEAR_TRIGGER",
      evidence: "Gross margin fell below the review threshold.",
    });

    expect(result.confirmedStatus).toBe("NOT_TRIGGERED");
    expect(result.pendingSuggestion).toEqual({
      status: "NEAR_TRIGGER",
      evidence: "Gross margin fell below the review threshold.",
    });
  });

  it("creates, rejects, and confirms condition status changes without overwriting the confirmed status prematurely", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    const condition = createCondition({
      database,
      cardId: createdCard.card.id,
      category: "EXIT",
      description: "Exit if revenue guidance is cut.",
      evidence: "Management commentary remains stable for now.",
      ...repositories,
      now: () => FIXED_NOW,
    });

    const rejected = rejectConditionSuggestion({
      database,
      conditionId: condition.id,
      suggestedStatus: "NEAR_TRIGGER",
      evidence: "Revenue guidance language softened slightly.",
      reason: "Not enough to change the confirmed status yet.",
      cards: repositories.cards,
      conditions: repositories.conditions,
      events: repositories.events,
      audit: repositories.audit,
      now: () => FIXED_NOW,
    });

    const storedAfterReject = repositories.conditions.get(condition.id);
    expect(rejected.status).toBe("NOT_TRIGGERED");
    expect(storedAfterReject).toMatchObject({
      id: condition.id,
      status: "NOT_TRIGGERED",
      evidence: "Management commentary remains stable for now.",
    });

    const confirmed = confirmConditionStatus({
      database,
      conditionId: condition.id,
      status: "TRIGGERED",
      evidence: "Company cut next-quarter revenue guidance by 12%.",
      cards: repositories.cards,
      conditions: repositories.conditions,
      events: repositories.events,
      audit: repositories.audit,
      now: () => FIXED_NOW,
    });

    const conditionRows = database
      .prepare<
        [string],
        {
          status: string;
          evidence: string | null;
        }
      >(
        `SELECT status, evidence
         FROM conditions
         WHERE id = ?`,
      )
      .all(condition.id);
    const eventKinds = database
      .prepare<[string], { kind: string }>(
        `SELECT kind
         FROM card_events
         WHERE card_id = ?
         ORDER BY rowid`,
      )
      .all(createdCard.card.id)
      .map((row) => row.kind);
    const auditActions = database
      .prepare<[string], { action: string }>(
        `SELECT action
         FROM audit_log
         WHERE entity_id = ?
         ORDER BY rowid`,
      )
      .all(condition.id)
      .map((row) => row.action);

    expect(confirmed).toMatchObject({
      id: condition.id,
      status: "TRIGGERED",
      evidence: "Company cut next-quarter revenue guidance by 12%.",
    });
    expect(conditionRows).toEqual([
      {
        status: "TRIGGERED",
        evidence: "Company cut next-quarter revenue guidance by 12%.",
      },
    ]);
    expect(eventKinds).toEqual([
      "CARD_CREATED",
      "CONDITION_CREATED",
      "CONDITION_SUGGESTION_REJECTED",
      "CONDITION_STATUS_CONFIRMED",
    ]);
    expect(auditActions).toEqual([
      "CONDITION_CREATED",
      "CONDITION_SUGGESTION_REJECTED",
      "CONDITION_STATUS_CONFIRMED",
    ]);
  });

  it("rolls back a condition confirmation when audit persistence fails", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);
    const condition = createCondition({
      database,
      cardId: createdCard.card.id,
      category: "REDUCE",
      description: "Reduce if capex guidance expands too quickly.",
      evidence: null,
      ...repositories,
      now: () => FIXED_NOW,
    });

    expect(() =>
      confirmConditionStatus({
        database,
        conditionId: condition.id,
        status: "NEAR_TRIGGER",
        evidence: "Capex guidance moved higher by 8%.",
        cards: repositories.cards,
        conditions: repositories.conditions,
        events: repositories.events,
        audit: new FailingAuditRepository(),
        now: () => FIXED_NOW,
      }),
    ).toThrow(/audit failure/i);

    expect(repositories.conditions.get(condition.id)).toMatchObject({
      id: condition.id,
      status: "NOT_TRIGGERED",
      evidence: null,
    });
    expect(rowCount(database, "conditions")).toBe(1);
    expect(rowCount(database, "card_events")).toBe(2);
    expect(rowCount(database, "audit_log")).toBe(2);
  });

  it("rejects condition status changes after the card is archived", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);
    const condition = createCondition({
      database,
      cardId: createdCard.card.id,
      category: "EXIT",
      description: "Exit if the thesis is invalidated.",
      evidence: null,
      ...repositories,
      now: () => FIXED_NOW,
    });

    repositories.cards.archive(createdCard.card.id, "2026-09-18", FIXED_NOW);

    expect(() =>
      confirmConditionStatus({
        database,
        conditionId: condition.id,
        status: "TRIGGERED",
        evidence: "Late evidence after archive.",
        cards: repositories.cards,
        conditions: repositories.conditions,
        events: repositories.events,
        audit: repositories.audit,
        now: () => FIXED_NOW,
      }),
    ).toThrow(/archived card/i);
    expect(() =>
      rejectConditionSuggestion({
        database,
        conditionId: condition.id,
        suggestedStatus: "TRIGGERED",
        evidence: "Late suggestion after archive.",
        reason: "Should be frozen.",
        cards: repositories.cards,
        conditions: repositories.conditions,
        events: repositories.events,
        audit: repositories.audit,
        now: () => FIXED_NOW,
      }),
    ).toThrow(/archived card/i);
    expect(repositories.conditions.get(condition.id)).toMatchObject({
      status: "NOT_TRIGGERED",
      updatedAt: FIXED_NOW,
    });
  });
});
