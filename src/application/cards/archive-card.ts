import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type {
  AuditRepository,
  CardRepository,
  EventRepository,
} from "@/application/ports";
import { parseTradeDate } from "./trade-date";

export interface ArchiveCardInput {
  database: Database.Database;
  cardId: string;
  closedTradeDate: string;
  cards: CardRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export function archiveCard(input: ArchiveCardInput) {
  const normalized = validateArchiveInput(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const occurredAt = getNow();
    const previous = input.cards.get(normalized.cardId);
    if (!previous) {
      throw new Error("card not found");
    }
    if (previous.status === "ARCHIVED") {
      throw new Error("card is already archived");
    }
    if (normalized.closedTradeDate < previous.openedTradeDate) {
      throw new Error("closed trade date cannot be before opened trade date");
    }

    const archived = input.cards.archive(
      previous.id,
      normalized.closedTradeDate,
      occurredAt,
    );
    input.events.append({
      id: randomUUID(),
      cardId: previous.id,
      kind: "CARD_ARCHIVED",
      occurredAt: normalized.closedTradeDate,
      recordedAt: occurredAt,
      summary: `Archived on ${normalized.closedTradeDate}`,
      payloadJson: JSON.stringify({
        closedTradeDate: normalized.closedTradeDate,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "trading_card",
      entityId: previous.id,
      action: "ARCHIVE",
      beforeJson: JSON.stringify(previous),
      afterJson: JSON.stringify(archived),
      occurredAt,
    });

    return archived;
  });

  return transaction.immediate();
}

function validateArchiveInput(input: ArchiveCardInput) {
  const closedTradeDate = requireText(input.closedTradeDate, "closed trade date");
  parseTradeDate(closedTradeDate, "closed trade date");

  return {
    cardId: requireText(input.cardId, "card id"),
    closedTradeDate,
  };
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} is required`);
  }
  return trimmed;
}
