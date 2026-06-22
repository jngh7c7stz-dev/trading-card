// @vitest-environment node

import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { openDatabase } from "@/infrastructure/db/client";
import { createCardAction } from "./cards";
import { createConditionAction } from "./conditions";
import { recordSnapshotAction } from "./snapshots";
import { recordTradeAction } from "./trades";

const previousDataDir = process.env.TRADING_CARD_DATA_DIR;
let dataDir: string | undefined;

afterEach(() => {
  if (previousDataDir === undefined) {
    delete process.env.TRADING_CARD_DATA_DIR;
  } else {
    process.env.TRADING_CARD_DATA_DIR = previousDataDir;
  }
  if (dataDir) {
    rmSync(dataDir, { force: true, recursive: true });
    dataDir = undefined;
  }
});

describe("manual entry actions", () => {
  it("returns field errors for invalid card input", async () => {
    useTempDataDir();

    const result = await createCardAction(
      formData({
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "FUNDAMENTAL",
        openedTradeDate: "2026-06-12",
        coreThesis: "",
        pricedIn: "Market expects iPhone demand normalization.",
        potentialSurprise: "Services margin expansion remains underappreciated.",
      }),
    );

    expect(result).toEqual({
      ok: false,
      fieldErrors: {
        coreThesis: ["核心逻辑不能为空"],
      },
    });
  });

  it("rejects unsupported trade types", async () => {
    useTempDataDir();

    const result = await createCardAction(
      formData({
        symbol: "AAPL",
        securityName: "Apple Inc.",
        market: "US",
        exchangeTimezone: "America/New_York",
        currency: "USD",
        tradeType: "SWING",
        openedTradeDate: "2026-06-12",
        coreThesis: "Valid thesis.",
        pricedIn: "Priced in.",
        potentialSurprise: "Potential surprise.",
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.fieldErrors?.tradeType).toEqual([
      "交易类型不支持",
    ]);
  });

  it("creates cards, conditions, and trades through application use cases", async () => {
    useTempDataDir();

    const created = await createCardAction(validCardForm());
    expect(created.ok).toBe(true);
    if (!created.ok) {
      throw new Error("expected card creation to succeed");
    }

    const condition = await createConditionAction(
      formData({
        cardId: created.cardId,
        category: "INVALIDATION",
        description: "Services growth falls below thesis range.",
        evidence: "Initial manual condition.",
      }),
    );
    const trade = await recordTradeAction(
      formData({
        cardId: created.cardId,
        accountId: "ibkr",
        accountName: "IBKR",
        broker: "IBKR",
        accountBaseCurrency: "USD",
        side: "BUY",
        quantity: "100",
        price: "10",
        fee: "1",
        currency: "USD",
        occurredAtUtc: "2026-06-17T14:30:00.000Z",
        brokerTimestamp: "2026-06-17 10:30:00",
        brokerTimezone: "America/New_York",
      }),
    );

    expect(condition.ok).toBe(true);
    expect(trade.ok).toBe(true);
    expect(trade.ok ? trade.archivedCardId : undefined).toBeNull();
    expect(tableCount("trading_cards")).toBe(1);
    expect(tableCount("conditions")).toBe(1);
    expect(tableCount("trades")).toBe(1);
  });

  it("returns a domain error when a sale exceeds the current account quantity", async () => {
    useTempDataDir();
    const created = await createCardAction(validCardForm());
    if (!created.ok) {
      throw new Error("expected card creation to succeed");
    }

    const result = await recordTradeAction(
      formData({
        cardId: created.cardId,
        accountId: "ibkr",
        accountName: "IBKR",
        broker: "IBKR",
        accountBaseCurrency: "USD",
        side: "SELL",
        quantity: "1",
        price: "10",
        fee: "0",
        currency: "USD",
        occurredAtUtc: "2026-06-17T14:30:00.000Z",
        brokerTimestamp: "2026-06-17 10:30:00",
        brokerTimezone: "America/New_York",
      }),
    );

    expect(result.ok).toBe(false);
    expect(result.ok ? undefined : result.formError).toMatch(
      /cannot sell more shares/i,
    );
    expect(tableCount("trades")).toBe(0);
  });

  it("returns field errors for invalid trade numbers and timestamps", async () => {
    useTempDataDir();
    const created = await createCardAction(validCardForm());
    if (!created.ok) {
      throw new Error("expected card creation to succeed");
    }

    const result = await recordTradeAction(
      formData({
        cardId: created.cardId,
        accountId: "ibkr",
        accountName: "IBKR",
        broker: "IBKR",
        accountBaseCurrency: "USD",
        side: "BUY",
        quantity: "1,000",
        price: "ten",
        fee: "-1",
        currency: "USD",
        occurredAtUtc: "2026-06-17 14:30:00",
        brokerTimestamp: "2026-06-17 10:30:00",
        brokerTimezone: "America/New_York",
      }),
    );

    expect(result.ok).toBe(false);
    if (result.ok) {
      throw new Error("expected trade validation to fail");
    }
    expect(result.fieldErrors).toMatchObject({
      quantity: ["数量必须是普通小数"],
      price: ["价格必须是普通小数"],
      fee: ["费用必须是普通小数"],
      occurredAtUtc: [
        "UTC 成交时间必须类似 2026-06-17T14:30:00.000Z",
      ],
    });
    expect(tableCount("trades")).toBe(0);
  });

  it("records account snapshots through the snapshot use case", async () => {
    useTempDataDir();

    const result = await recordSnapshotAction(
      formData({
        accountId: "ibkr",
        accountName: "IBKR 主账户",
        broker: "IBKR",
        accountBaseCurrency: "USD",
        snapshotDate: "2026-06-01",
        netLiquidation: "100000",
        cash: "25000",
        positionsValue: "75000",
        currency: "USD",
      }),
    );

    expect(result).toEqual({
      ok: true,
      snapshotId: expect.any(String),
    });
    expect(tableCount("account_snapshots")).toBe(1);
  });
});

function useTempDataDir() {
  dataDir = mkdtempSync(path.join(tmpdir(), "trading-card-actions-"));
  process.env.TRADING_CARD_DATA_DIR = dataDir;
}

function validCardForm(): FormData {
  return formData({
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
  });
}

function formData(values: Record<string, string>): FormData {
  const data = new FormData();
  for (const [key, value] of Object.entries(values)) {
    data.set(key, value);
  }
  return data;
}

function tableCount(table: string): number {
  const client = openDatabase();
  try {
    return (
      client.database
        .prepare(`SELECT COUNT(*) AS count FROM ${table}`)
        .get() as { count: number }
    ).count;
  } finally {
    client.close();
  }
}
