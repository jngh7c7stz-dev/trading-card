import type {
  AuditEntry,
  CardEvent,
  LogicVersion,
  Market,
  Security,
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

