import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type {
  AuditRepository,
  CardRepository,
  EventRepository,
  LogicRepository,
} from "@/application/ports";
import { parseUtcTimestamp } from "./trade-date";

export interface ReviseLogicInput {
  database: Database.Database;
  cardId: string;
  coreThesis: string;
  pricedIn: string;
  potentialSurprise: string;
  changeReason: string;
  effectiveAt: string;
  confirmedAt: string | null;
  cards: CardRepository;
  logic: LogicRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export function reviseLogic(input: ReviseLogicInput) {
  const normalized = validateReviseInput(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const recordedAt = getNow();
    const card = input.cards.get(normalized.cardId);
    if (!card) {
      throw new Error("card not found");
    }
    if (card.status === "ARCHIVED") {
      throw new Error("archived card cannot be revised");
    }
    const previous = input.logic.latest(card.id);
    if (!previous) {
      throw new Error("card has no logic version");
    }

    const logic = input.logic.append({
      id: randomUUID(),
      cardId: card.id,
      version: previous.version + 1,
      coreThesis: normalized.coreThesis,
      pricedIn: normalized.pricedIn,
      potentialSurprise: normalized.potentialSurprise,
      changeReason: normalized.changeReason,
      effectiveAt: normalized.effectiveAt,
      confirmedAt: normalized.confirmedAt ?? recordedAt,
    });

    input.events.append({
      id: randomUUID(),
      cardId: card.id,
      kind: "LOGIC_REVISED",
      occurredAt: normalized.effectiveAt,
      recordedAt,
      summary: normalized.changeReason,
      payloadJson: JSON.stringify({
        previousLogicVersionId: previous.id,
        logicVersionId: logic.id,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "trading_card",
      entityId: card.id,
      action: "LOGIC_REVISED",
      beforeJson: JSON.stringify(previous),
      afterJson: JSON.stringify(logic),
      occurredAt: recordedAt,
    });

    return logic;
  });

  return transaction.immediate();
}

function validateReviseInput(input: ReviseLogicInput) {
  const effectiveAt = requireText(input.effectiveAt, "effective at");
  const confirmedAt = input.confirmedAt?.trim() || null;
  parseUtcTimestamp(effectiveAt, "effective at");
  if (confirmedAt) {
    parseUtcTimestamp(confirmedAt, "confirmed at");
  }

  return {
    cardId: requireText(input.cardId, "card id"),
    coreThesis: requireText(input.coreThesis, "core thesis"),
    pricedIn: requireText(input.pricedIn, "priced in"),
    potentialSurprise: requireText(
      input.potentialSurprise,
      "potential surprise",
    ),
    changeReason: requireText(input.changeReason, "change reason"),
    effectiveAt,
    confirmedAt,
  };
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} is required`);
  }
  return trimmed;
}
