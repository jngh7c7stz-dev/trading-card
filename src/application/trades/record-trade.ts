import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import type {
  AccountRepository,
  AuditRepository,
  CardRepository,
  EventRepository,
  SecurityRepository,
  TradeRepository,
} from "@/application/ports";
import { calculatePosition, type CalculatedPosition } from "@/domain/accounting";
import { tradeSides, type Trade, type TradeSide } from "@/domain/card";
import { exchangeTradeDate } from "@/domain/trading-date";
import { parseUtcTimestamp } from "../cards/trade-date";

const decimalString = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/);

const recordTradeSchema = z.object({
  database: z.custom<Database.Database>(),
  cardId: z.string().trim().min(1),
  accountId: z.string().trim().min(1),
  accountName: z.string().trim().min(1),
  broker: z.string().trim().min(1),
  accountBaseCurrency: z.string().trim().regex(/^[A-Z]{3}$/),
  side: z.enum(tradeSides),
  quantity: decimalString,
  price: decimalString,
  fee: decimalString,
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
  occurredAtUtc: z.string().trim().min(1),
  brokerTimestamp: z.string().trim().min(1),
  brokerTimezone: z.string().trim().min(1),
});

export interface RecordTradeInput
  extends z.infer<typeof recordTradeSchema> {
  cards: CardRepository;
  securities: SecurityRepository;
  accounts: AccountRepository;
  trades: TradeRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export interface RecordTradeResult {
  trade: Trade;
  accountPosition: CalculatedPosition;
  aggregatePosition: CalculatedPosition;
  archivedCardId: string | null;
}

export function recordTrade(input: RecordTradeInput): RecordTradeResult {
  const normalized = validateRecordTrade(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const recordedAt = getNow();
    const card = input.cards.get(normalized.cardId);
    if (!card) {
      throw new Error("card not found");
    }
    if (card.status === "ARCHIVED") {
      throw new Error("archived card cannot record trades");
    }
    const security = input.securities.get(card.securityId);
    if (!security) {
      throw new Error("security not found");
    }
    const account =
      input.accounts.get(normalized.accountId) ??
      input.accounts.create({
        id: normalized.accountId,
        name: normalized.accountName,
        broker: normalized.broker,
        baseCurrency: normalized.accountBaseCurrency,
        createdAt: recordedAt,
      });
    const tradeDate = exchangeTradeDate(
      normalized.occurredAtUtc,
      security.exchangeTimezone,
    );
    if (tradeDate < card.openedTradeDate) {
      throw new Error("trade date cannot be before opened trade date");
    }
    const trade = input.trades.append({
      id: randomUUID(),
      cardId: card.id,
      accountId: account.id,
      side: normalized.side,
      quantity: normalized.quantity,
      price: normalized.price,
      fee: normalized.fee,
      currency: normalized.currency,
      tradeDate,
      occurredAtUtc: normalized.occurredAtUtc,
      brokerTimestamp: normalized.brokerTimestamp,
      brokerTimezone: normalized.brokerTimezone,
      createdAt: recordedAt,
    });
    const accountPosition = calculatePosition(
      input.trades.listForCardAccount(card.id, account.id),
    );
    const aggregatePosition = calculatePosition(input.trades.listForCard(card.id));

    input.events.append({
      id: randomUUID(),
      cardId: card.id,
      kind: `TRADE_${trade.side}`,
      occurredAt: trade.occurredAtUtc,
      recordedAt,
      summary: `${trade.side} ${trade.quantity} @ ${trade.price}`,
      payloadJson: JSON.stringify({
        tradeId: trade.id,
        accountId: trade.accountId,
        tradeDate: trade.tradeDate,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "trade",
      entityId: trade.id,
      action: "TRADE_RECORDED",
      beforeJson: null,
      afterJson: JSON.stringify(trade),
      occurredAt: recordedAt,
    });

    let archivedCardId: string | null = null;
    if (aggregatePosition.quantity === "0") {
      const archived = input.cards.archive(card.id, trade.tradeDate, recordedAt);
      input.events.append({
        id: randomUUID(),
        cardId: card.id,
        kind: "CARD_ARCHIVED",
        occurredAt: trade.tradeDate,
        recordedAt,
        summary: `Archived after full exit on ${trade.tradeDate}`,
        payloadJson: JSON.stringify({ tradeId: trade.id }),
      });
      input.audit.append({
        id: randomUUID(),
        entityType: "trading_card",
        entityId: card.id,
        action: "ARCHIVE",
        beforeJson: JSON.stringify(card),
        afterJson: JSON.stringify(archived),
        occurredAt: recordedAt,
      });
      archivedCardId = archived.id;
    }

    return {
      trade,
      accountPosition,
      aggregatePosition,
      archivedCardId,
    };
  });

  return transaction.immediate();
}

function validateRecordTrade(input: RecordTradeInput) {
  const parsed = recordTradeSchema.parse(input);
  parseUtcTimestamp(parsed.occurredAtUtc, "occurred at utc");

  if (!tradeSides.includes(parsed.side as TradeSide)) {
    throw new Error("trade side is invalid");
  }

  return parsed;
}
