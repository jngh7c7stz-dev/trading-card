// @vitest-environment node

import { afterEach, describe, expect, it } from "vitest";
import type { Database } from "better-sqlite3";
import type { AuditRepository, NewAuditEntry } from "@/application/ports";
import type { ArchiveCardInput } from "@/application/cards/archive-card";
import { archiveCard } from "@/application/cards/archive-card";
import type { CreateCardInput } from "@/application/cards/create-card";
import { createCard } from "@/application/cards/create-card";
import type { ReviseLogicInput } from "@/application/cards/revise-logic";
import { reviseLogic } from "@/application/cards/revise-logic";
import {
  SqliteAuditRepository,
  SqliteEventRepository,
} from "@/infrastructure/db/audit-repository";
import {
  SqliteCardRepository,
  SqliteLogicRepository,
  SqliteSecurityRepository,
} from "@/infrastructure/db/card-repository";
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

function createRepositories(database: Database) {
  return {
    cards: new SqliteCardRepository(database),
    logic: new SqliteLogicRepository(database),
    securities: new SqliteSecurityRepository(database),
    events: new SqliteEventRepository(database),
    audit: new SqliteAuditRepository(database),
  };
}

function rowCount(database: Database, table: string): number {
  return (
    database
      .prepare(`SELECT COUNT(*) AS count FROM ${table}`)
      .get() as { count: number }
  ).count;
}

function createLifecycleHarness(database: Database) {
  const repositories = createRepositories(database);

  return {
    create(
      input: Omit<
        CreateCardInput,
        "cards" | "logic" | "securities" | "events" | "audit" | "now"
      >,
    ) {
      return createCard({
        ...input,
        ...repositories,
        now: () => FIXED_NOW,
      });
    },
    revise(
      input: Omit<
        ReviseLogicInput,
        "cards" | "logic" | "events" | "audit" | "now"
      >,
    ) {
      return reviseLogic({
        ...input,
        ...repositories,
        now: () => FIXED_NOW,
      });
    },
    archive(
      input: Omit<ArchiveCardInput, "cards" | "events" | "audit" | "now">,
    ) {
      return archiveCard({
        ...input,
        ...repositories,
        now: () => FIXED_NOW,
      });
    },
  };
}

let testDatabase: TestDatabase | undefined;

afterEach(() => {
  testDatabase?.cleanup();
  testDatabase = undefined;
});

describe("trading card lifecycle", () => {
  it("creates a card, versions logic immutably, and archives without deleting history", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);

    const created = lifecycle.create({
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
    });

    const revised = lifecycle.revise({
      database,
      cardId: created.card.id,
      coreThesis: "Services growth, buybacks, and AI attach broaden upside.",
      pricedIn: "Consensus models only modest services acceleration.",
      potentialSurprise: "AI-driven hardware refresh plus services monetization.",
      changeReason: "Post-earnings thesis refinement.",
      effectiveAt: "2026-08-01T13:30:00.000Z",
      confirmedAt: "2026-08-01T20:00:00.000Z",
    });

    const archived = lifecycle.archive({
      database,
      cardId: created.card.id,
      closedTradeDate: "2026-09-18",
    });

    expect(created.card.status).toBe("OPEN");
    expect(created.logic.version).toBe(1);
    expect(revised.version).toBe(2);
    expect(archived.status).toBe("ARCHIVED");
    expect(archived.closedTradeDate).toBe("2026-09-18");

    const cardRow = database
      .prepare<
        [string],
        {
          status: string;
          closed_trade_date: string | null;
        }
      >(
        `SELECT status, closed_trade_date
         FROM trading_cards
         WHERE id = ?`,
      )
      .get(created.card.id);
    const logicRows = database
      .prepare<
        [string],
        {
          version: number;
          core_thesis: string;
          change_reason: string;
          effective_at: string;
          confirmed_at: string | null;
        }
      >(
        `SELECT version, core_thesis, change_reason, effective_at, confirmed_at
         FROM logic_versions
         WHERE card_id = ?
         ORDER BY version`,
      )
      .all(created.card.id);
    const events = database
      .prepare<
        [string],
        {
          kind: string;
          occurred_at: string;
          recorded_at: string;
        }
      >(
        `SELECT kind, occurred_at, recorded_at
         FROM card_events
         WHERE card_id = ?
         ORDER BY rowid`,
      )
      .all(created.card.id);
    const auditRows = database
      .prepare<
        [string],
        {
          entity_type: string;
          action: string;
        }
      >(
        `SELECT entity_type, action
         FROM audit_log
         WHERE entity_id = ?
         ORDER BY rowid`,
      )
      .all(created.card.id);

    expect(cardRow).toEqual({
      status: "ARCHIVED",
      closed_trade_date: "2026-09-18",
    });
    expect(logicRows).toEqual([
      {
        version: 1,
        core_thesis:
          "Services growth plus buybacks keep compounding free cash flow.",
        change_reason: "Initial thesis capture.",
        effective_at: "2026-06-12T13:30:00.000Z",
        confirmed_at: FIXED_NOW,
      },
      {
        version: 2,
        core_thesis: "Services growth, buybacks, and AI attach broaden upside.",
        change_reason: "Post-earnings thesis refinement.",
        effective_at: "2026-08-01T13:30:00.000Z",
        confirmed_at: "2026-08-01T20:00:00.000Z",
      },
    ]);
    expect(events).toEqual([
      {
        kind: "CARD_CREATED",
        occurred_at: "2026-06-12T13:30:00.000Z",
        recorded_at: FIXED_NOW,
      },
      {
        kind: "LOGIC_REVISED",
        occurred_at: "2026-08-01T13:30:00.000Z",
        recorded_at: FIXED_NOW,
      },
      {
        kind: "CARD_ARCHIVED",
        occurred_at: "2026-09-18",
        recorded_at: FIXED_NOW,
      },
    ]);
    expect(auditRows).toEqual([
      { entity_type: "trading_card", action: "CARD_CREATED" },
      { entity_type: "trading_card", action: "LOGIC_REVISED" },
      { entity_type: "trading_card", action: "ARCHIVE" },
    ]);
    expect(rowCount(database, "trading_cards")).toBe(1);
    expect(rowCount(database, "logic_versions")).toBe(2);
    expect(rowCount(database, "card_events")).toBe(3);
    expect(rowCount(database, "audit_log")).toBeGreaterThanOrEqual(3);
  });

  it("reuses the same security for duplicate market and symbol pairs", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);

    const first = lifecycle.create({
      database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "FUNDAMENTAL",
      openedTradeDate: "2026-06-12",
      coreThesis: "First thesis.",
      pricedIn: "First priced in.",
      potentialSurprise: "First surprise.",
      changeReason: "Initial thesis capture.",
      effectiveAt: "2026-06-12T13:30:00.000Z",
      previousCardId: null,
    });
    const second = lifecycle.create({
      database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "TREND",
      openedTradeDate: "2026-06-13",
      coreThesis: "Second thesis.",
      pricedIn: "Second priced in.",
      potentialSurprise: "Second surprise.",
      changeReason: "Initial thesis capture.",
      effectiveAt: "2026-06-13T13:30:00.000Z",
      previousCardId: first.card.id,
    });

    const securityIds = database
      .prepare<[], { id: string }>("SELECT id FROM securities ORDER BY rowid")
      .all()
      .map(({ id }) => id);

    expect(securityIds).toHaveLength(1);
    expect(first.card.securityId).toBe(second.card.securityId);
    expect(first.card.securityId).toBe(securityIds[0]);
    expect(rowCount(database, "trading_cards")).toBe(2);
    expect(rowCount(database, "logic_versions")).toBe(2);
    expect(rowCount(database, "card_events")).toBe(2);
  });

  it("rejects invalid card creation before writing any database rows", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);

    expect(() =>
      lifecycle.create({
        database,
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "FUNDAMENTAL",
        openedTradeDate: "2026-06-12",
        coreThesis: "   ",
        pricedIn: "Priced in.",
        potentialSurprise: "Potential surprise.",
        changeReason: "Initial thesis capture.",
        effectiveAt: "2026-06-12T13:30:00.000Z",
        previousCardId: null,
      }),
    ).toThrow(/core thesis/i);
    expect(() =>
      lifecycle.create({
        database,
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "SWING" as "FUNDAMENTAL",
        openedTradeDate: "2026-06-12",
        coreThesis: "Valid thesis.",
        pricedIn: "Priced in.",
        potentialSurprise: "Potential surprise.",
        changeReason: "Initial thesis capture.",
        effectiveAt: "2026-06-12T13:30:00.000Z",
        previousCardId: null,
      }),
    ).toThrow(/trade type/i);

    expect(rowCount(database, "securities")).toBe(0);
    expect(rowCount(database, "trading_cards")).toBe(0);
    expect(rowCount(database, "logic_versions")).toBe(0);
    expect(rowCount(database, "card_events")).toBe(0);
    expect(rowCount(database, "audit_log")).toBe(0);
  });

  it("rejects invalid trading dates before writing rows", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);

    expect(() =>
      lifecycle.create({
        database,
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "FUNDAMENTAL",
        openedTradeDate: "2026-02-30",
        coreThesis: "Valid thesis.",
        pricedIn: "Priced in.",
        potentialSurprise: "Potential surprise.",
        changeReason: "Initial thesis capture.",
        effectiveAt: "2026-06-12T13:30:00.000Z",
        previousCardId: null,
      }),
    ).toThrow(/opened trade date/i);
    expect(rowCount(database, "trading_cards")).toBe(0);
  });

  it("rejects invalid lifecycle timestamps before writing rows", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);

    expect(() =>
      lifecycle.create({
        database,
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "FUNDAMENTAL",
        openedTradeDate: "2026-06-12",
        coreThesis: "Valid thesis.",
        pricedIn: "Priced in.",
        potentialSurprise: "Potential surprise.",
        changeReason: "Initial thesis capture.",
        effectiveAt: "2026-02-30T13:30:00.000Z",
        previousCardId: null,
      }),
    ).toThrow(/effective at/i);
    expect(rowCount(database, "trading_cards")).toBe(0);

    const created = lifecycle.create({
      database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "FUNDAMENTAL",
      openedTradeDate: "2026-06-12",
      coreThesis: "Valid thesis.",
      pricedIn: "Priced in.",
      potentialSurprise: "Potential surprise.",
      changeReason: "Initial thesis capture.",
      effectiveAt: "2026-06-12T13:30:00.000Z",
      previousCardId: null,
    });

    expect(() =>
      lifecycle.revise({
        database,
        cardId: created.card.id,
        coreThesis: "Updated thesis.",
        pricedIn: "Updated priced in.",
        potentialSurprise: "Updated surprise.",
        changeReason: "Needed revision.",
        effectiveAt: "2026-08-01T13:30:00.000Z",
        confirmedAt: "2026-08-01T20:00:00",
      }),
    ).toThrow(/confirmed at/i);
    expect(rowCount(database, "logic_versions")).toBe(1);
    expect(rowCount(database, "card_events")).toBe(1);
  });

  it("rejects lifecycle operations for missing cards or invalid archive inputs", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);

    expect(() =>
      lifecycle.revise({
        database,
        cardId: "missing-card",
        coreThesis: "Updated thesis.",
        pricedIn: "Updated priced in.",
        potentialSurprise: "Updated surprise.",
        changeReason: "Needed revision.",
        effectiveAt: "2026-08-01T13:30:00.000Z",
        confirmedAt: "2026-08-01T20:00:00.000Z",
      }),
    ).toThrow(/card not found/i);
    expect(() =>
      lifecycle.archive({
        database,
        cardId: "missing-card",
        closedTradeDate: "2026-09-18",
      }),
    ).toThrow(/card not found/i);
    expect(() =>
      lifecycle.archive({
        database,
        cardId: "missing-card",
        closedTradeDate: "   ",
      }),
    ).toThrow(/closed trade date/i);
  });

  it("rejects closing before the opened trade date", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);
    const created = lifecycle.create({
      database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "FUNDAMENTAL",
      openedTradeDate: "2026-06-12",
      coreThesis: "Valid thesis.",
      pricedIn: "Priced in.",
      potentialSurprise: "Potential surprise.",
      changeReason: "Initial thesis capture.",
      effectiveAt: "2026-06-12T13:30:00.000Z",
      previousCardId: null,
    });

    expect(() =>
      lifecycle.archive({
        database,
        cardId: created.card.id,
        closedTradeDate: "2026-06-11",
      }),
    ).toThrow(/before opened trade date/i);
    expect(rowCount(database, "card_events")).toBe(1);
    expect(rowCount(database, "audit_log")).toBe(1);
  });

  it("rejects archiving an already archived card without deleting history", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);
    const created = lifecycle.create({
      database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "FUNDAMENTAL",
      openedTradeDate: "2026-06-12",
      coreThesis: "Valid thesis.",
      pricedIn: "Priced in.",
      potentialSurprise: "Potential surprise.",
      changeReason: "Initial thesis capture.",
      effectiveAt: "2026-06-12T13:30:00.000Z",
      previousCardId: null,
    });

    lifecycle.archive({
      database,
      cardId: created.card.id,
      closedTradeDate: "2026-09-18",
    });

    expect(() =>
      lifecycle.archive({
        database,
        cardId: created.card.id,
        closedTradeDate: "2026-09-19",
      }),
    ).toThrow(/already archived/i);
    expect(rowCount(database, "trading_cards")).toBe(1);
    expect(rowCount(database, "logic_versions")).toBe(1);
    expect(rowCount(database, "card_events")).toBe(2);
  });

  it("rejects logic revisions after a card is archived", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const lifecycle = createLifecycleHarness(database);
    const created = lifecycle.create({
      database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "FUNDAMENTAL",
      openedTradeDate: "2026-06-12",
      coreThesis: "Valid thesis.",
      pricedIn: "Priced in.",
      potentialSurprise: "Potential surprise.",
      changeReason: "Initial thesis capture.",
      effectiveAt: "2026-06-12T13:30:00.000Z",
      previousCardId: null,
    });

    lifecycle.archive({
      database,
      cardId: created.card.id,
      closedTradeDate: "2026-09-18",
    });

    expect(() =>
      lifecycle.revise({
        database,
        cardId: created.card.id,
        coreThesis: "Late revised thesis.",
        pricedIn: "Late revised priced in.",
        potentialSurprise: "Late revised surprise.",
        changeReason: "Should not mutate archived history.",
        effectiveAt: "2026-10-01T13:30:00.000Z",
        confirmedAt: "2026-10-01T20:00:00.000Z",
      }),
    ).toThrow(/archived card/i);
    expect(rowCount(database, "trading_cards")).toBe(1);
    expect(rowCount(database, "logic_versions")).toBe(1);
    expect(rowCount(database, "card_events")).toBe(2);
  });

  it("rolls back card creation when an audit write fails", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);

    expect(() =>
      createCard({
        database,
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "FUNDAMENTAL",
        openedTradeDate: "2026-06-12",
        coreThesis: "Valid thesis.",
        pricedIn: "Priced in.",
        potentialSurprise: "Potential surprise.",
        changeReason: "Initial thesis capture.",
        effectiveAt: "2026-06-12T13:30:00.000Z",
        previousCardId: null,
        ...repositories,
        audit: new FailingAuditRepository(),
        now: () => FIXED_NOW,
      }),
    ).toThrow(/audit failure/i);

    expect(rowCount(database, "securities")).toBe(0);
    expect(rowCount(database, "trading_cards")).toBe(0);
    expect(rowCount(database, "logic_versions")).toBe(0);
    expect(rowCount(database, "card_events")).toBe(0);
    expect(rowCount(database, "audit_log")).toBe(0);
  });
});
