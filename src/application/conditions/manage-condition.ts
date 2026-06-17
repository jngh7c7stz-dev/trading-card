import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import type {
  AuditRepository,
  CardRepository,
  ConditionRepository,
  EventRepository,
  LogicRepository,
} from "@/application/ports";
import {
  conditionCategories,
  conditionStatuses,
  type ConditionCategory,
  type ConditionStatus,
  type PendingConditionSuggestion,
} from "@/domain/card";

export interface CreateConditionInput {
  database: Database.Database;
  cardId: string;
  category: ConditionCategory;
  description: string;
  evidence: string | null;
  conditions: ConditionRepository;
  cards: CardRepository;
  logic: LogicRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export interface SuggestConditionStatusInput {
  currentStatus: ConditionStatus;
  suggestedStatus: ConditionStatus;
  evidence: string;
}

export interface ConfirmConditionStatusInput {
  database: Database.Database;
  conditionId: string;
  status: ConditionStatus;
  evidence: string;
  cards: CardRepository;
  conditions: ConditionRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export interface RejectConditionSuggestionInput {
  database: Database.Database;
  conditionId: string;
  suggestedStatus: ConditionStatus;
  evidence: string;
  reason: string;
  cards: CardRepository;
  conditions: ConditionRepository;
  events: EventRepository;
  audit: AuditRepository;
  now?: () => string;
}

export function createCondition(input: CreateConditionInput) {
  const normalized = validateCreateCondition(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const occurredAt = getNow();
    const card = input.cards.get(normalized.cardId);
    if (!card) {
      throw new Error("card not found");
    }
    if (card.status === "ARCHIVED") {
      throw new Error("archived card cannot add conditions");
    }
    const latestLogic = input.logic.latest(card.id);
    if (!latestLogic) {
      throw new Error("card has no logic version");
    }

    const condition = input.conditions.create({
      id: randomUUID(),
      cardId: card.id,
      logicVersionId: latestLogic.id,
      category: normalized.category,
      description: normalized.description,
      status: "NOT_TRIGGERED",
      evidence: normalized.evidence,
      createdAt: occurredAt,
      updatedAt: occurredAt,
    });
    input.events.append({
      id: randomUUID(),
      cardId: card.id,
      kind: "CONDITION_CREATED",
      occurredAt,
      recordedAt: occurredAt,
      summary: condition.description,
      payloadJson: JSON.stringify({
        conditionId: condition.id,
        category: condition.category,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "condition",
      entityId: condition.id,
      action: "CONDITION_CREATED",
      beforeJson: null,
      afterJson: JSON.stringify(condition),
      occurredAt,
    });

    return condition;
  });

  return transaction.immediate();
}

export function suggestConditionStatus(input: SuggestConditionStatusInput): {
  confirmedStatus: ConditionStatus;
  pendingSuggestion: PendingConditionSuggestion;
} {
  if (!conditionStatuses.includes(input.currentStatus)) {
    throw new Error("current status is invalid");
  }
  if (!conditionStatuses.includes(input.suggestedStatus)) {
    throw new Error("suggested status is invalid");
  }

  return {
    confirmedStatus: input.currentStatus,
    pendingSuggestion: {
      status: input.suggestedStatus,
      evidence: requireText(input.evidence, "evidence"),
    },
  };
}

export function confirmConditionStatus(input: ConfirmConditionStatusInput) {
  const normalized = validateStatusChange(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const occurredAt = getNow();
    const previous = input.conditions.get(normalized.conditionId);
    if (!previous) {
      throw new Error("condition not found");
    }
    ensureCardCanChangeCondition(input.cards, previous.cardId);
    const condition = input.conditions.updateStatus(
      previous.id,
      normalized.status,
      normalized.evidence,
      occurredAt,
    );
    input.events.append({
      id: randomUUID(),
      cardId: previous.cardId,
      kind: "CONDITION_STATUS_CONFIRMED",
      occurredAt,
      recordedAt: occurredAt,
      summary: `Condition status confirmed as ${condition.status}`,
      payloadJson: JSON.stringify({
        conditionId: condition.id,
        previousStatus: previous.status,
        status: condition.status,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "condition",
      entityId: condition.id,
      action: "CONDITION_STATUS_CONFIRMED",
      beforeJson: JSON.stringify(previous),
      afterJson: JSON.stringify(condition),
      occurredAt,
    });

    return condition;
  });

  return transaction.immediate();
}

export function rejectConditionSuggestion(input: RejectConditionSuggestionInput) {
  const normalized = validateRejectSuggestion(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const occurredAt = getNow();
    const condition = input.conditions.get(normalized.conditionId);
    if (!condition) {
      throw new Error("condition not found");
    }
    ensureCardCanChangeCondition(input.cards, condition.cardId);
    input.events.append({
      id: randomUUID(),
      cardId: condition.cardId,
      kind: "CONDITION_SUGGESTION_REJECTED",
      occurredAt,
      recordedAt: occurredAt,
      summary: normalized.reason,
      payloadJson: JSON.stringify({
        conditionId: condition.id,
        confirmedStatus: condition.status,
        suggestedStatus: normalized.suggestedStatus,
        evidence: normalized.evidence,
      }),
    });
    input.audit.append({
      id: randomUUID(),
      entityType: "condition",
      entityId: condition.id,
      action: "CONDITION_SUGGESTION_REJECTED",
      beforeJson: JSON.stringify(condition),
      afterJson: JSON.stringify({
        confirmedStatus: condition.status,
        rejectedSuggestion: {
          status: normalized.suggestedStatus,
          evidence: normalized.evidence,
          reason: normalized.reason,
        },
      }),
      occurredAt,
    });

    return condition;
  });

  return transaction.immediate();
}

function validateCreateCondition(input: CreateConditionInput) {
  if (!conditionCategories.includes(input.category)) {
    throw new Error("condition category is invalid");
  }

  return {
    cardId: requireText(input.cardId, "card id"),
    category: input.category,
    description: requireText(input.description, "description"),
    evidence: optionalText(input.evidence),
  };
}

function validateStatusChange(input: ConfirmConditionStatusInput) {
  if (!conditionStatuses.includes(input.status)) {
    throw new Error("condition status is invalid");
  }

  return {
    conditionId: requireText(input.conditionId, "condition id"),
    status: input.status,
    evidence: requireText(input.evidence, "evidence"),
  };
}

function validateRejectSuggestion(input: RejectConditionSuggestionInput) {
  if (!conditionStatuses.includes(input.suggestedStatus)) {
    throw new Error("suggested status is invalid");
  }

  return {
    conditionId: requireText(input.conditionId, "condition id"),
    suggestedStatus: input.suggestedStatus,
    evidence: requireText(input.evidence, "evidence"),
    reason: requireText(input.reason, "reason"),
  };
}

function requireText(value: string, label: string): string {
  const trimmed = value.trim();
  if (!trimmed) {
    throw new Error(`${label} is required`);
  }
  return trimmed;
}

function optionalText(value: string | null): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

function ensureCardCanChangeCondition(
  cards: CardRepository,
  cardId: string,
): void {
  const card = cards.get(cardId);
  if (!card) {
    throw new Error("card not found");
  }
  if (card.status === "ARCHIVED") {
    throw new Error("archived card cannot change condition status");
  }
}
