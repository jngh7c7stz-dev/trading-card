// @vitest-environment node

import { afterEach, describe, expect, it } from "vitest";
import type { Database } from "better-sqlite3";
import type { AuditRepository, NewAuditEntry } from "@/application/ports";
import { createCard } from "@/application/cards/create-card";
import type { RecordTradeInput } from "@/application/trades/record-trade";
import { recordTrade } from "@/application/trades/record-trade";
import { SqliteAuditRepository } from "@/infrastructure/db/audit-repository";
import {
  SqliteCardRepository,
  SqliteLogicRepository,
  SqliteSecurityRepository,
} from "@/infrastructure/db/card-repository";
import { SqliteEventRepository } from "@/infrastructure/db/event-repository";
import {
  SqliteAccountRepository,
  SqliteTradeRepository,
} from "@/infrastructure/db/trade-repository";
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
    accounts: new SqliteAccountRepository(database),
    trades: new SqliteTradeRepository(database),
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
    cards: repositories.cards,
    logic: repositories.logic,
    securities: repositories.securities,
    events: repositories.events,
    audit: repositories.audit,
    now: () => FIXED_NOW,
  });
}

function confirmedTrade(
  overrides: Partial<
    Omit<
      RecordTradeInput,
      | "database"
      | "cardId"
      | "cards"
      | "securities"
      | "accounts"
      | "trades"
      | "events"
      | "audit"
      | "now"
    >
  > = {},
) {
  return {
    accountId: "ibkr",
    accountName: "Interactive Brokers",
    broker: "IBKR",
    accountBaseCurrency: "USD",
    side: "BUY" as const,
    quantity: "100",
    price: "10",
    fee: "1",
    currency: "USD",
    occurredAtUtc: "2026-06-17T19:45:00.000Z",
    brokerTimestamp: "2026-06-17 15:45:00",
    brokerTimezone: "America/New_York",
    ...overrides,
  };
}

let testDatabase: TestDatabase | undefined;

afterEach(() => {
  testDatabase?.cleanup();
  testDatabase = undefined;
});

describe("recordTrade", () => {
  it("records confirmed trades and recalculates each broker account independently", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    const first = recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade(),
      ...repositories,
      now: () => FIXED_NOW,
    });
    const second = recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade({
        accountId: "caixin",
        accountName: "Caixin Prime",
        broker: "CAIXIN",
        quantity: "20",
        price: "8",
        fee: "0.5",
        occurredAtUtc: "2026-06-18T01:30:00.000Z",
        brokerTimestamp: "2026-06-17 21:30:00",
      }),
      ...repositories,
      now: () => FIXED_NOW,
    });

    expect(first.accountPosition.quantity).toBe("100");
    expect(first.aggregatePosition.quantity).toBe("100");
    expect(first.trade.tradeDate).toBe("2026-06-17");
    expect(second.accountPosition.quantity).toBe("20");
    expect(second.aggregatePosition.quantity).toBe("120");
    expect(second.trade.tradeDate).toBe("2026-06-17");
    expect(repositories.trades.listForCardAccount(createdCard.card.id, "ibkr")).toHaveLength(1);
    expect(repositories.trades.listForCardAccount(createdCard.card.id, "caixin")).toHaveLength(1);
    expect(repositories.trades.listForCard(createdCard.card.id)).toHaveLength(2);
  });

  it("rejects a sale that would create a short position in one account even if the card is net long", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade(),
      ...repositories,
      now: () => FIXED_NOW,
    });
    recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade({
        accountId: "caixin",
        accountName: "Caixin Prime",
        broker: "CAIXIN",
        quantity: "20",
        price: "8",
        fee: "0.5",
        occurredAtUtc: "2026-06-18T01:30:00.000Z",
        brokerTimestamp: "2026-06-17 21:30:00",
      }),
      ...repositories,
      now: () => FIXED_NOW,
    });

    expect(() =>
      recordTrade({
        database,
        cardId: createdCard.card.id,
        ...confirmedTrade({
          side: "SELL",
          quantity: "110",
          price: "11",
          fee: "1",
          occurredAtUtc: "2026-06-18T14:00:00.000Z",
          brokerTimestamp: "2026-06-18 10:00:00",
        }),
        ...repositories,
        now: () => FIXED_NOW,
      }),
    ).toThrow(/cannot sell more shares than the current long position/i);

    expect(rowCount(database, "trades")).toBe(2);
    expect(rowCount(database, "card_events")).toBe(3);
    expect(rowCount(database, "audit_log")).toBe(3);
  });

  it("rejects trades before the card opened trade date", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    expect(() =>
      recordTrade({
        database,
        cardId: createdCard.card.id,
        ...confirmedTrade({
          occurredAtUtc: "2026-06-10T14:00:00.000Z",
          brokerTimestamp: "2026-06-10 10:00:00",
        }),
        ...repositories,
        now: () => FIXED_NOW,
      }),
    ).toThrow(/before opened trade date/i);
    expect(rowCount(database, "broker_accounts")).toBe(0);
    expect(rowCount(database, "trades")).toBe(0);
    expect(rowCount(database, "card_events")).toBe(1);
  });

  it("archives the card instead of deleting it when the aggregate quantity reaches zero", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade(),
      ...repositories,
      now: () => FIXED_NOW,
    });
    const exit = recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade({
        side: "SELL",
        quantity: "100",
        price: "12",
        fee: "1",
        occurredAtUtc: "2026-06-18T14:00:00.000Z",
        brokerTimestamp: "2026-06-18 10:00:00",
      }),
      ...repositories,
      now: () => FIXED_NOW,
    });

    const card = repositories.cards.get(createdCard.card.id);
    const eventKinds = database
      .prepare<[string], { kind: string }>(
        `SELECT kind
         FROM card_events
         WHERE card_id = ?
         ORDER BY rowid`,
      )
      .all(createdCard.card.id)
      .map((row) => row.kind);

    expect(exit.aggregatePosition.quantity).toBe("0");
    expect(exit.archivedCardId).toBe(createdCard.card.id);
    expect(card).toMatchObject({
      id: createdCard.card.id,
      status: "ARCHIVED",
      closedTradeDate: "2026-06-18",
    });
    expect(eventKinds).toEqual([
      "CARD_CREATED",
      "TRADE_BUY",
      "TRADE_SELL",
      "CARD_ARCHIVED",
    ]);
    expect(rowCount(database, "trading_cards")).toBe(1);
    expect(rowCount(database, "trades")).toBe(2);
  });

  it("keeps the card open when one account exits but another account still holds", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade(),
      ...repositories,
      now: () => FIXED_NOW,
    });
    recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade({
        accountId: "caixin",
        accountName: "Caixin Prime",
        broker: "CAIXIN",
        quantity: "20",
        price: "8",
        fee: "0.5",
        occurredAtUtc: "2026-06-18T01:30:00.000Z",
        brokerTimestamp: "2026-06-17 21:30:00",
      }),
      ...repositories,
      now: () => FIXED_NOW,
    });
    const partialExit = recordTrade({
      database,
      cardId: createdCard.card.id,
      ...confirmedTrade({
        side: "SELL",
        quantity: "100",
        price: "12",
        fee: "1",
        occurredAtUtc: "2026-06-18T14:00:00.000Z",
        brokerTimestamp: "2026-06-18 10:00:00",
      }),
      ...repositories,
      now: () => FIXED_NOW,
    });

    const card = repositories.cards.get(createdCard.card.id);
    expect(partialExit.accountPosition.quantity).toBe("0");
    expect(partialExit.aggregatePosition.quantity).toBe("20");
    expect(partialExit.archivedCardId).toBeNull();
    expect(card).toMatchObject({
      id: createdCard.card.id,
      status: "OPEN",
      closedTradeDate: null,
    });
  });

  it("rolls back the trade, event, and account write if audit persistence fails", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const repositories = createRepositories(database);
    const createdCard = seedCard(database);

    expect(() =>
      recordTrade({
        database,
        cardId: createdCard.card.id,
        ...confirmedTrade(),
        cards: repositories.cards,
        securities: repositories.securities,
        accounts: repositories.accounts,
        trades: repositories.trades,
        events: repositories.events,
        audit: new FailingAuditRepository(),
        now: () => FIXED_NOW,
      }),
    ).toThrow(/audit failure/i);

    expect(rowCount(database, "broker_accounts")).toBe(0);
    expect(rowCount(database, "trades")).toBe(0);
    expect(rowCount(database, "card_events")).toBe(1);
    expect(rowCount(database, "audit_log")).toBe(1);
  });
});
