import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type {
  AuditRepository,
  CardRepository,
  EventRepository,
  LogicRepository,
  SecurityRepository,
} from "@/application/ports";
import {
  markets,
  type Market,
  type TradeType,
  tradeTypes,
} from "@/domain/card";
import { parseTradeDate, parseUtcTimestamp } from "./trade-date";

export interface CreateCardInput {
  database: Database.Database;
  symbol: string;
  securityName: string;
  market: Market;
  exchangeTimezone: string;
  currency: string;
  tradeType: TradeType;
  openedTradeDate: string;
  coreThesis: string;
  pricedIn: string;
  potentialSurprise: string;
  changeReason: string;
  effectiveAt: string;
  previousCardId: string | null;
  cards: CardRepository;
  logic: LogicRepository;
  securities: SecurityRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export function createCard(input: CreateCardInput) {
  const normalized = validateCreateInput(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const occurredAt = getNow();
    const existingSecurity = input.securities.findByMarketAndSymbol(
      normalized.market,
      normalized.symbol,
    );
    const security =
      existingSecurity ??
      input.securities.create({
        id: randomUUID(),
        symbol: normalized.symbol,
        name: normalized.securityName,
        market: normalized.market,
        exchangeTimezone: normalized.exchangeTimezone,
        currency: normalized.currency,
        createdAt: occurredAt,
      });

    const card = input.cards.create({
      id: randomUUID(),
      securityId: security.id,
      tradeType: normalized.tradeType,
      status: "OPEN",
      openedTradeDate: normalized.openedTradeDate,
      previousCardId: normalized.previousCardId,
      createdAt: occurredAt,
      updatedAt: occurredAt,
    });
    const logic = input.logic.append({
      id: randomUUID(),
      cardId: card.id,
      version: 1,
      coreThesis: normalized.coreThesis,
      pricedIn: normalized.pricedIn,
      potentialSurprise: normalized.potentialSurprise,
      changeReason: normalized.changeReason,
      effectiveAt: normalized.effectiveAt,
      confirmedAt: occurredAt,
    });

    input.events.append({
      id: randomUUID(),
      cardId: card.id,
      kind: "CARD_CREATED",
      occurredAt: normalized.effectiveAt,
      recordedAt: occurredAt,
      summary: "Trading card created",
      payloadJson: JSON.stringify({
        securityId: security.id,
        logicVersionId: logic.id,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "trading_card",
      entityId: card.id,
      action: "CARD_CREATED",
      beforeJson: null,
      afterJson: JSON.stringify({ card, logic, security }),
      occurredAt,
    });

    return { card, logic, security };
  });

  return transaction.immediate();
}

function validateCreateInput(input: CreateCardInput) {
  const symbol = requireText(input.symbol, "symbol").toUpperCase();
  const securityName = requireText(input.securityName, "security name");
  const exchangeTimezone = requireText(
    input.exchangeTimezone,
    "exchange timezone",
  );
  const currency = requireText(input.currency, "currency").toUpperCase();
  const openedTradeDate = requireText(
    input.openedTradeDate,
    "opened trade date",
  );
  const coreThesis = requireText(input.coreThesis, "core thesis");
  const pricedIn = requireText(input.pricedIn, "priced in");
  const potentialSurprise = requireText(
    input.potentialSurprise,
    "potential surprise",
  );
  const changeReason = requireText(input.changeReason, "change reason");
  const effectiveAt = requireText(input.effectiveAt, "effective at");

  if (!markets.includes(input.market)) {
    throw new Error("market must be CN, HK, or US");
  }
  if (!tradeTypes.includes(input.tradeType)) {
    throw new Error("trade type must be FUNDAMENTAL, TREND, or EVENT");
  }
  if (!/^[A-Z]{3}$/.test(currency)) {
    throw new Error("currency must be a 3-letter ISO code");
  }
  parseTradeDate(openedTradeDate, "opened trade date");
  parseUtcTimestamp(effectiveAt, "effective at");

  return {
    symbol,
    securityName,
    market: input.market,
    exchangeTimezone,
    currency,
    tradeType: input.tradeType,
    openedTradeDate,
    coreThesis,
    pricedIn,
    potentialSurprise,
    changeReason,
    effectiveAt,
    previousCardId: input.previousCardId,
  };
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} is required`);
  }
  return trimmed;
}
