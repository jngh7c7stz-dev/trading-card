// @vitest-environment node

import { afterEach, describe, expect, it } from "vitest";
import type { Database } from "better-sqlite3";
import { createCard } from "@/application/cards/create-card";
import { recordTrade } from "@/application/trades/record-trade";
import {
  SqliteAuditRepository,
  SqliteEventRepository,
} from "@/infrastructure/db/audit-repository";
import {
  SqliteCardRepository,
  SqliteLogicRepository,
  SqliteSecurityRepository,
} from "@/infrastructure/db/card-repository";
import {
  SqliteAccountRepository,
  SqliteTradeRepository,
} from "@/infrastructure/db/trade-repository";
import { createTestDatabase, type TestDatabase } from "@/test/temp-data-dir";
import { SqliteCardQuery } from "./card-query";

const FIXED_NOW = "2026-06-17T08:09:10.111Z";

function repositories(database: Database) {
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
  const repo = repositories(database);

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
    cards: repo.cards,
    logic: repo.logic,
    securities: repo.securities,
    events: repo.events,
    audit: repo.audit,
    now: () => FIXED_NOW,
  });
}

function record(
  database: Database,
  input: {
    cardId: string;
    accountId: string;
    accountName: string;
    side: "BUY" | "SELL";
    quantity: string;
    price: string;
    occurredAtUtc: string;
  },
) {
  const repo = repositories(database);

  return recordTrade({
    database,
    cardId: input.cardId,
    accountId: input.accountId,
    accountName: input.accountName,
    broker: input.accountName,
    accountBaseCurrency: "USD",
    side: input.side,
    quantity: input.quantity,
    price: input.price,
    fee: "0",
    currency: "USD",
    occurredAtUtc: input.occurredAtUtc,
    brokerTimestamp: input.occurredAtUtc,
    brokerTimezone: "America/New_York",
    ...repo,
    now: () => FIXED_NOW,
  });
}

let testDatabase: TestDatabase | undefined;

afterEach(() => {
  testDatabase?.cleanup();
  testDatabase = undefined;
});

describe("SqliteCardQuery", () => {
  it("aggregates realized PnL from account-level positions instead of pooling trades", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const card = seedCard(database);

    record(database, {
      cardId: card.card.id,
      accountId: "account-a",
      accountName: "Account A",
      side: "BUY",
      quantity: "10",
      price: "100",
      occurredAtUtc: "2026-06-15T14:30:00.000Z",
    });
    record(database, {
      cardId: card.card.id,
      accountId: "account-b",
      accountName: "Account B",
      side: "BUY",
      quantity: "10",
      price: "200",
      occurredAtUtc: "2026-06-16T14:30:00.000Z",
    });
    record(database, {
      cardId: card.card.id,
      accountId: "account-a",
      accountName: "Account A",
      side: "SELL",
      quantity: "10",
      price: "150",
      occurredAtUtc: "2026-06-17T14:30:00.000Z",
    });

    const detail = new SqliteCardQuery(database).getDetail(card.card.id);

    expect(detail?.accountPositions).toHaveLength(2);
    expect(detail?.aggregatePosition).toMatchObject({
      quantity: "10",
      averageCost: "200",
      realizedPnl: "500",
      totalCostBasis: "2000",
    });
    expect(new SqliteCardQuery(database).listCards("OPEN")[0]).toMatchObject({
      realizedPnl: "500",
      quantity: "10",
    });
  });

  it("orders a same-day full-exit trade before the archive timeline event", () => {
    testDatabase = createTestDatabase();
    const { database } = testDatabase;
    const card = seedCard(database);

    record(database, {
      cardId: card.card.id,
      accountId: "account-a",
      accountName: "Account A",
      side: "BUY",
      quantity: "10",
      price: "100",
      occurredAtUtc: "2026-06-15T14:30:00.000Z",
    });
    record(database, {
      cardId: card.card.id,
      accountId: "account-a",
      accountName: "Account A",
      side: "SELL",
      quantity: "10",
      price: "150",
      occurredAtUtc: "2026-09-18T20:00:00.000Z",
    });

    const detail = new SqliteCardQuery(database).getDetail(card.card.id);

    expect(detail?.events.map((event) => event.kind)).toEqual([
      "CARD_CREATED",
      "TRADE_BUY",
      "TRADE_SELL",
      "CARD_ARCHIVED",
    ]);
  });
});
