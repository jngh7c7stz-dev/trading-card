export const markets = ["CN", "HK", "US"] as const;
export const tradeTypes = ["FUNDAMENTAL", "TREND", "EVENT"] as const;
export const cardStatuses = ["OPEN", "ARCHIVED"] as const;
export const conditionCategories = [
  "INVALIDATION",
  "REDUCE",
  "EXIT",
  "REENTRY",
] as const;
export const conditionStatuses = [
  "NOT_TRIGGERED",
  "NEAR_TRIGGER",
  "TRIGGERED",
  "INVALIDATED",
] as const;
export const tradeSides = ["BUY", "SELL"] as const;

export type Market = (typeof markets)[number];
export type TradeType = (typeof tradeTypes)[number];
export type CardStatus = (typeof cardStatuses)[number];
export type ConditionCategory = (typeof conditionCategories)[number];
export type ConditionStatus = (typeof conditionStatuses)[number];
export type TradeSide = (typeof tradeSides)[number];

export interface Security {
  id: string;
  symbol: string;
  name: string;
  market: Market;
  exchangeTimezone: string;
  currency: string;
  createdAt: string;
}

export interface TradingCard {
  id: string;
  securityId: string;
  tradeType: TradeType;
  status: CardStatus;
  openedTradeDate: string;
  closedTradeDate: string | null;
  previousCardId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LogicVersion {
  id: string;
  cardId: string;
  version: number;
  coreThesis: string;
  pricedIn: string;
  potentialSurprise: string;
  changeReason: string;
  effectiveAt: string;
  confirmedAt: string | null;
}

export interface CardEvent {
  id: string;
  cardId: string;
  kind: string;
  occurredAt: string;
  recordedAt: string;
  summary: string;
  payloadJson: string | null;
}

export interface AuditEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeJson: string | null;
  afterJson: string | null;
  occurredAt: string;
}

export interface Condition {
  id: string;
  cardId: string;
  logicVersionId: string;
  category: ConditionCategory;
  description: string;
  status: ConditionStatus;
  evidence: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface PendingConditionSuggestion {
  status: ConditionStatus;
  evidence: string;
}

export interface BrokerAccount {
  id: string;
  name: string;
  broker: string;
  baseCurrency: string;
  createdAt: string;
}

export interface AccountSnapshot {
  id: string;
  accountId: string;
  snapshotDate: string;
  netLiquidation: string;
  cash: string;
  positionsValue: string;
  currency: string;
  createdAt: string;
}

export interface Trade {
  id: string;
  cardId: string;
  accountId: string;
  side: TradeSide;
  quantity: string;
  price: string;
  fee: string;
  currency: string;
  tradeDate: string;
  occurredAtUtc: string;
  brokerTimestamp: string;
  brokerTimezone: string;
  createdAt: string;
}
