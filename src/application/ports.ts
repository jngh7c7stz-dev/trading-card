import type {
  AuditEntry,
  AccountSnapshot,
  CardEvent,
  BrokerAccount,
  Condition,
  ConditionCategory,
  ConditionStatus,
  LogicVersion,
  Market,
  Security,
  Trade,
  TradeSide,
  TradingCard,
  TradeType,
} from "@/domain/card";

export interface NewSecurityRecord {
  id: string;
  symbol: string;
  name: string;
  market: Market;
  exchangeTimezone: string;
  currency: string;
  createdAt: string;
}

export interface SecurityRepository {
  findByMarketAndSymbol(market: Market, symbol: string): Security | null;
  get(id: string): Security | null;
  create(input: NewSecurityRecord): Security;
}

export interface NewCardRecord {
  id: string;
  securityId: string;
  tradeType: TradeType;
  status: "OPEN";
  openedTradeDate: string;
  previousCardId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface CardRepository {
  create(input: NewCardRecord): TradingCard;
  get(id: string): TradingCard | null;
  archive(id: string, closedTradeDate: string, updatedAt: string): TradingCard;
}

export interface NewLogicVersion {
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

export interface LogicRepository {
  append(input: NewLogicVersion): LogicVersion;
  latest(cardId: string): LogicVersion | null;
  list(cardId: string): LogicVersion[];
}

export interface NewCardEvent {
  id: string;
  cardId: string;
  kind: string;
  occurredAt: string;
  recordedAt: string;
  summary: string;
  payloadJson: string | null;
}

export interface EventRepository {
  append(input: NewCardEvent): CardEvent;
}

export interface NewAuditEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  beforeJson: string | null;
  afterJson: string | null;
  occurredAt: string;
}

export interface AuditRepository {
  append(entry: NewAuditEntry): AuditEntry;
  listFor(entityType: string, entityId: string): AuditEntry[];
}

export interface NewConditionRecord {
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

export interface ConditionRepository {
  create(input: NewConditionRecord): Condition;
  get(id: string): Condition | null;
  updateStatus(
    id: string,
    status: ConditionStatus,
    evidence: string | null,
    updatedAt: string,
  ): Condition;
  listForCard(cardId: string): Condition[];
}

export interface NewBrokerAccountRecord {
  id: string;
  name: string;
  broker: string;
  baseCurrency: string;
  createdAt: string;
}

export interface AccountRepository {
  get(id: string): BrokerAccount | null;
  create(input: NewBrokerAccountRecord): BrokerAccount;
}

export interface NewTradeRecord {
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

export interface TradeRepository {
  append(input: NewTradeRecord): Trade;
  listForCard(cardId: string): Trade[];
  listForCardAccount(cardId: string, accountId: string): Trade[];
}

export interface NewAccountSnapshotRecord {
  id: string;
  accountId: string;
  snapshotDate: string;
  netLiquidation: string;
  cash: string;
  positionsValue: string;
  currency: string;
  createdAt: string;
}

export interface SnapshotRepository {
  getForAccountDate(
    accountId: string,
    snapshotDate: string,
  ): AccountSnapshot | null;
  upsert(input: NewAccountSnapshotRecord): AccountSnapshot;
  listForAccount(accountId: string): AccountSnapshot[];
}
