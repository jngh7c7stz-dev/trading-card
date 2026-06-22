// @vitest-environment node

import { afterEach, describe, expect, it } from "vitest";
import { confirmConditionStatus, createCondition } from "@/application/conditions/manage-condition";
import { createCard } from "@/application/cards/create-card";
import { SqliteAuditRepository, SqliteEventRepository } from "@/infrastructure/db/audit-repository";
import {
  SqliteCardRepository,
  SqliteLogicRepository,
  SqliteSecurityRepository,
} from "@/infrastructure/db/card-repository";
import { SqliteConditionRepository } from "@/infrastructure/db/condition-repository";
import { SqliteDashboardQuery } from "@/infrastructure/db/dashboard-query";
import { SqliteSnapshotRepository } from "@/infrastructure/db/snapshot-repository";
import { SqliteAccountRepository } from "@/infrastructure/db/trade-repository";
import { recordSnapshot } from "@/application/snapshots/record-snapshot";
import { createTestDatabase, type TestDatabase } from "@/test/temp-data-dir";

let context: TestDatabase | null = null;

afterEach(() => {
  context?.cleanup();
  context = null;
});

describe("dashboard read model", () => {
  it("puts only near-trigger and triggered conditions into the review queue", () => {
    context = createTestDatabase();
    const repositories = createRepositories(context);
    const card = createCard({
      ...repositories,
      database: context.database,
      symbol: "AAPL",
      securityName: "Apple Inc.",
      market: "US",
      exchangeTimezone: "America/New_York",
      currency: "USD",
      tradeType: "FUNDAMENTAL",
      openedTradeDate: "2026-06-01",
      coreThesis: "Services growth can beat expectations.",
      pricedIn: "Hardware softness is priced in.",
      potentialSurprise: "Services margins expand faster.",
      changeReason: "Initial thesis.",
      effectiveAt: "2026-06-01T14:30:00.000Z",
      previousCardId: null,
      now: () => "2026-06-01T14:30:00.000Z",
    }).card;

    const notTriggered = createCondition({
      ...repositories,
      database: context.database,
      cardId: card.id,
      category: "INVALIDATION",
      description: "Services growth slows but has not broken the thesis.",
      evidence: null,
      now: () => "2026-06-02T10:00:00.000Z",
    });
    const nearTrigger = createCondition({
      ...repositories,
      database: context.database,
      cardId: card.id,
      category: "REDUCE",
      description: "Gross margin is close to the reduction threshold.",
      evidence: null,
      now: () => "2026-06-02T11:00:00.000Z",
    });
    const triggered = createCondition({
      ...repositories,
      database: context.database,
      cardId: card.id,
      category: "EXIT",
      description: "Revenue guide broke the exit condition.",
      evidence: null,
      now: () => "2026-06-02T12:00:00.000Z",
    });

    confirmConditionStatus({
      ...repositories,
      database: context.database,
      conditionId: nearTrigger.id,
      status: "NEAR_TRIGGER",
      evidence: "Margin compressed toward the threshold.",
      now: () => "2026-06-03T10:00:00.000Z",
    });
    confirmConditionStatus({
      ...repositories,
      database: context.database,
      conditionId: triggered.id,
      status: "TRIGGERED",
      evidence: "Revenue guide crossed the exit threshold.",
      now: () => "2026-06-03T11:00:00.000Z",
    });

    const dashboard = new SqliteDashboardQuery(context.database).getDashboard();

    expect(dashboard.reviewQueue.map((item) => item.conditionId)).toEqual([
      triggered.id,
      nearTrigger.id,
    ]);
    expect(dashboard.reviewQueue).toEqual([
      expect.objectContaining({
        symbol: "AAPL",
        status: "TRIGGERED",
        description: "Revenue guide broke the exit condition.",
      }),
      expect.objectContaining({
        symbol: "AAPL",
        status: "NEAR_TRIGGER",
        description: "Gross margin is close to the reduction threshold.",
      }),
    ]);
    expect(
      dashboard.reviewQueue.map((item) => item.conditionId),
    ).not.toContain(notTriggered.id);
  });

  it("does not draw a partial CNY net-worth line when any snapshot currency lacks FX", () => {
    context = createTestDatabase();
    const repositories = createSnapshotRepositories(context);

    recordSnapshot({
      ...repositories,
      database: context.database,
      accountId: "cn",
      accountName: "Caixin",
      broker: "Caixin",
      accountBaseCurrency: "CNY",
      snapshotDate: "2026-06-01",
      netLiquidation: "100000",
      cash: "10000",
      positionsValue: "90000",
      currency: "CNY",
      now: () => "2026-06-01T09:00:00.000Z",
    });
    recordSnapshot({
      ...repositories,
      database: context.database,
      accountId: "ibkr",
      accountName: "IBKR",
      broker: "IBKR",
      accountBaseCurrency: "USD",
      snapshotDate: "2026-06-01",
      netLiquidation: "10000",
      cash: "1000",
      positionsValue: "9000",
      currency: "USD",
      now: () => "2026-06-01T10:00:00.000Z",
    });

    const dashboard = new SqliteDashboardQuery(context.database).getDashboard();

    expect(dashboard.missingFx).toEqual(["USD"]);
    expect(dashboard.cnyTotal).toBeNull();
    expect(dashboard.netWorthSeries).toEqual([]);
  });

  it("aggregates same-date CNY snapshots into one net-worth point", () => {
    context = createTestDatabase();
    const repositories = createSnapshotRepositories(context);

    recordSnapshot({
      ...repositories,
      database: context.database,
      accountId: "cn-a",
      accountName: "Caixin A",
      broker: "Caixin",
      accountBaseCurrency: "CNY",
      snapshotDate: "2026-06-01",
      netLiquidation: "100000",
      cash: "10000",
      positionsValue: "90000",
      currency: "CNY",
      now: () => "2026-06-01T09:00:00.000Z",
    });
    recordSnapshot({
      ...repositories,
      database: context.database,
      accountId: "cn-b",
      accountName: "Caixin B",
      broker: "Caixin",
      accountBaseCurrency: "CNY",
      snapshotDate: "2026-06-01",
      netLiquidation: "40000",
      cash: "5000",
      positionsValue: "35000",
      currency: "CNY",
      now: () => "2026-06-01T10:00:00.000Z",
    });

    const dashboard = new SqliteDashboardQuery(context.database).getDashboard();

    expect(dashboard.missingFx).toEqual([]);
    expect(dashboard.netWorthSeries).toEqual([
      { date: "2026-06-01", value: "140000", kind: "BROKER_SNAPSHOT" },
    ]);
  });
});

function createRepositories(context: TestDatabase) {
  return {
    cards: new SqliteCardRepository(context.database),
    logic: new SqliteLogicRepository(context.database),
    securities: new SqliteSecurityRepository(context.database),
    conditions: new SqliteConditionRepository(context.database),
    events: new SqliteEventRepository(context.database),
    audit: new SqliteAuditRepository(context.database),
  };
}

function createSnapshotRepositories(context: TestDatabase) {
  return {
    accounts: new SqliteAccountRepository(context.database),
    snapshots: new SqliteSnapshotRepository(context.database),
    audit: new SqliteAuditRepository(context.database),
  };
}
