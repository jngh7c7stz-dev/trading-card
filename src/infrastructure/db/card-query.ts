import type Database from "better-sqlite3";
import { calculatePosition, type CalculatedPosition } from "@/domain/accounting";
import { decimal, canonical } from "@/domain/decimal";
import type {
  CardEvent,
  Condition,
  ConditionCategory,
  LogicVersion,
  Market,
  Security,
  Trade,
  TradeSide,
  TradingCard,
} from "@/domain/card";

export interface CardSummary {
  id: string;
  symbol: string;
  name: string;
  market: Market;
  tradeType: TradingCard["tradeType"];
  status: TradingCard["status"];
  openedTradeDate: string;
  closedTradeDate: string | null;
  latestThesis: string | null;
  quantity: string;
  realizedPnl: string;
}

export interface LinkedCardSummary {
  id: string;
  symbol: string;
  openedTradeDate: string;
  closedTradeDate: string | null;
}

export interface AccountPosition {
  accountId: string;
  accountName: string;
  broker: string;
  position: CalculatedPosition;
}

export interface CardDetail {
  card: TradingCard;
  security: Security;
  latestLogic: LogicVersion | null;
  logicVersions: LogicVersion[];
  conditionsByCategory: Record<ConditionCategory, Condition[]>;
  events: CardEvent[];
  accountPositions: AccountPosition[];
  aggregatePosition: CalculatedPosition;
  previousCard: LinkedCardSummary | null;
  nextCard: LinkedCardSummary | null;
}

interface CardDetailRow {
  card_id: string;
  security_id: string;
  trade_type: TradingCard["tradeType"];
  status: TradingCard["status"];
  opened_trade_date: string;
  closed_trade_date: string | null;
  previous_card_id: string | null;
  card_created_at: string;
  updated_at: string;
  symbol: string;
  name: string;
  market: Market;
  exchange_timezone: string;
  currency: string;
  security_created_at: string;
}

interface LogicRow {
  id: string;
  card_id: string;
  version: number;
  core_thesis: string;
  priced_in: string;
  potential_surprise: string;
  change_reason: string;
  effective_at: string;
  confirmed_at: string | null;
}

interface ConditionRow {
  id: string;
  card_id: string;
  logic_version_id: string;
  category: ConditionCategory;
  description: string;
  status: Condition["status"];
  evidence: string | null;
  created_at: string;
  updated_at: string;
}

interface EventRow {
  id: string;
  card_id: string;
  kind: string;
  occurred_at: string;
  recorded_at: string;
  summary: string;
  payload_json: string | null;
}

interface TradeRow {
  id: string;
  card_id: string;
  account_id: string;
  side: TradeSide;
  quantity: string;
  price: string;
  fee: string;
  currency: string;
  trade_date: string;
  occurred_at_utc: string;
  broker_timestamp: string;
  broker_timezone: string;
  created_at: string;
}

interface AccountRow {
  account_id: string;
  name: string;
  broker: string;
}

export class SqliteCardQuery {
  constructor(private readonly database: Database.Database) {}

  getDetail(cardId: string): CardDetail | null {
    const row = this.database
      .prepare<[string], CardDetailRow>(
        `SELECT
          c.id AS card_id,
          c.security_id,
          c.trade_type,
          c.status,
          c.opened_trade_date,
          c.closed_trade_date,
          c.previous_card_id,
          c.created_at AS card_created_at,
          c.updated_at,
          s.symbol,
          s.name,
          s.market,
          s.exchange_timezone,
          s.currency,
          s.created_at AS security_created_at
         FROM trading_cards c
         JOIN securities s ON s.id = c.security_id
         WHERE c.id = ?`,
      )
      .get(cardId);

    if (!row) {
      return null;
    }

    const card = mapCard(row);
    const logicVersions = this.listLogic(card.id);
    const events = this.listEvents(card.id);
    const trades = this.listTrades(card.id);
    const accountPositions = this.accountPositions(card.id, trades);

    return {
      card,
      security: mapSecurity(row),
      latestLogic: logicVersions.at(-1) ?? null,
      logicVersions,
      conditionsByCategory: groupConditions(this.listConditions(card.id)),
      events,
      accountPositions,
      aggregatePosition: aggregateAccountPositions(
        accountPositions.map((account) => account.position),
      ),
      previousCard: card.previousCardId
        ? this.linkedCard(card.previousCardId)
        : null,
      nextCard: this.nextCard(card.id),
    };
  }

  listCards(status: TradingCard["status"]): CardSummary[] {
    const rows = this.database
      .prepare<[TradingCard["status"]], CardDetailRow>(
        `SELECT
          c.id AS card_id,
          c.security_id,
          c.trade_type,
          c.status,
          c.opened_trade_date,
          c.closed_trade_date,
          c.previous_card_id,
          c.created_at AS card_created_at,
          c.updated_at,
          s.symbol,
          s.name,
          s.market,
          s.exchange_timezone,
          s.currency,
          s.created_at AS security_created_at
         FROM trading_cards c
         JOIN securities s ON s.id = c.security_id
         WHERE c.status = ?
         ORDER BY c.opened_trade_date DESC, c.rowid DESC`,
      )
      .all(status);

    return rows.map((row) => {
      const trades = this.listTrades(row.card_id);
      const latestLogic = this.listLogic(row.card_id).at(-1);
      const position = aggregateAccountPositions(
        this.accountPositions(row.card_id, trades).map(
          (account) => account.position,
        ),
      );

      return {
        id: row.card_id,
        symbol: row.symbol,
        name: row.name,
        market: row.market,
        tradeType: row.trade_type,
        status: row.status,
        openedTradeDate: row.opened_trade_date,
        closedTradeDate: row.closed_trade_date,
        latestThesis: latestLogic?.coreThesis ?? null,
        quantity: position.quantity,
        realizedPnl: position.realizedPnl,
      };
    });
  }

  private listLogic(cardId: string): LogicVersion[] {
    return this.database
      .prepare<[string], LogicRow>(
        `SELECT
          id,
          card_id,
          version,
          core_thesis,
          priced_in,
          potential_surprise,
          change_reason,
          effective_at,
          confirmed_at
         FROM logic_versions
         WHERE card_id = ?
         ORDER BY version`,
      )
      .all(cardId)
      .map(mapLogic);
  }

  private listConditions(cardId: string): Condition[] {
    return this.database
      .prepare<[string], ConditionRow>(
        `SELECT
          id,
          card_id,
          logic_version_id,
          category,
          description,
          status,
          evidence,
          created_at,
          updated_at
         FROM conditions
         WHERE card_id = ?
         ORDER BY rowid`,
      )
      .all(cardId)
      .map(mapCondition);
  }

  private listEvents(cardId: string): CardEvent[] {
    return this.database
      .prepare<[string], EventRow>(
        `SELECT
          id,
          card_id,
          kind,
          occurred_at,
          recorded_at,
          summary,
          payload_json
         FROM card_events
         WHERE card_id = ?
         ORDER BY recorded_at, rowid`,
      )
      .all(cardId)
      .map(mapEvent);
  }

  private listTrades(cardId: string): Trade[] {
    return this.database
      .prepare<[string], TradeRow>(
        `SELECT
          id,
          card_id,
          account_id,
          side,
          quantity,
          price,
          fee,
          currency,
          trade_date,
          occurred_at_utc,
          broker_timestamp,
          broker_timezone,
          created_at
         FROM trades
         WHERE card_id = ?
         ORDER BY occurred_at_utc, rowid`,
      )
      .all(cardId)
      .map(mapTrade);
  }

  private accountPositions(
    cardId: string,
    trades: Trade[],
  ): AccountPosition[] {
    const accounts = this.database
      .prepare<[string], AccountRow>(
        `SELECT DISTINCT
          t.account_id,
          a.name,
          a.broker
         FROM trades t
         JOIN broker_accounts a ON a.id = t.account_id
         WHERE t.card_id = ?
         ORDER BY a.name, t.account_id`,
      )
      .all(cardId);

    return accounts.map((account) => ({
      accountId: account.account_id,
      accountName: account.name,
      broker: account.broker,
      position: calculatePosition(
        trades.filter((trade) => trade.accountId === account.account_id),
      ),
    }));
  }

  private linkedCard(id: string): LinkedCardSummary | null {
    const detail = this.database
      .prepare<[string], CardDetailRow>(
        `SELECT
          c.id AS card_id,
          c.security_id,
          c.trade_type,
          c.status,
          c.opened_trade_date,
          c.closed_trade_date,
          c.previous_card_id,
          c.created_at AS card_created_at,
          c.updated_at,
          s.symbol,
          s.name,
          s.market,
          s.exchange_timezone,
          s.currency,
          s.created_at AS security_created_at
         FROM trading_cards c
         JOIN securities s ON s.id = c.security_id
         WHERE c.id = ?`,
      )
      .get(id);

    return detail ? mapLinkedCard(detail) : null;
  }

  private nextCard(cardId: string): LinkedCardSummary | null {
    const detail = this.database
      .prepare<[string], CardDetailRow>(
        `SELECT
          c.id AS card_id,
          c.security_id,
          c.trade_type,
          c.status,
          c.opened_trade_date,
          c.closed_trade_date,
          c.previous_card_id,
          c.created_at AS card_created_at,
          c.updated_at,
          s.symbol,
          s.name,
          s.market,
          s.exchange_timezone,
          s.currency,
          s.created_at AS security_created_at
         FROM trading_cards c
         JOIN securities s ON s.id = c.security_id
         WHERE c.previous_card_id = ?
         ORDER BY c.opened_trade_date ASC
         LIMIT 1`,
      )
      .get(cardId);

    return detail ? mapLinkedCard(detail) : null;
  }
}

function mapCard(row: CardDetailRow): TradingCard {
  return {
    id: row.card_id,
    securityId: row.security_id,
    tradeType: row.trade_type,
    status: row.status,
    openedTradeDate: row.opened_trade_date,
    closedTradeDate: row.closed_trade_date,
    previousCardId: row.previous_card_id,
    createdAt: row.card_created_at,
    updatedAt: row.updated_at,
  };
}

function mapSecurity(row: CardDetailRow): Security {
  return {
    id: row.security_id,
    symbol: row.symbol,
    name: row.name,
    market: row.market,
    exchangeTimezone: row.exchange_timezone,
    currency: row.currency,
    createdAt: row.security_created_at,
  };
}

function mapLogic(row: LogicRow): LogicVersion {
  return {
    id: row.id,
    cardId: row.card_id,
    version: row.version,
    coreThesis: row.core_thesis,
    pricedIn: row.priced_in,
    potentialSurprise: row.potential_surprise,
    changeReason: row.change_reason,
    effectiveAt: row.effective_at,
    confirmedAt: row.confirmed_at,
  };
}

function mapCondition(row: ConditionRow): Condition {
  return {
    id: row.id,
    cardId: row.card_id,
    logicVersionId: row.logic_version_id,
    category: row.category,
    description: row.description,
    status: row.status,
    evidence: row.evidence,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapEvent(row: EventRow): CardEvent {
  return {
    id: row.id,
    cardId: row.card_id,
    kind: row.kind,
    occurredAt: row.occurred_at,
    recordedAt: row.recorded_at,
    summary: row.summary,
    payloadJson: row.payload_json,
  };
}

function mapTrade(row: TradeRow): Trade {
  return {
    id: row.id,
    cardId: row.card_id,
    accountId: row.account_id,
    side: row.side,
    quantity: row.quantity,
    price: row.price,
    fee: row.fee,
    currency: row.currency,
    tradeDate: row.trade_date,
    occurredAtUtc: row.occurred_at_utc,
    brokerTimestamp: row.broker_timestamp,
    brokerTimezone: row.broker_timezone,
    createdAt: row.created_at,
  };
}

function groupConditions(
  conditions: Condition[],
): Record<ConditionCategory, Condition[]> {
  return {
    INVALIDATION: conditions.filter(
      (condition) => condition.category === "INVALIDATION",
    ),
    REDUCE: conditions.filter((condition) => condition.category === "REDUCE"),
    EXIT: conditions.filter((condition) => condition.category === "EXIT"),
    REENTRY: conditions.filter((condition) => condition.category === "REENTRY"),
  };
}

function mapLinkedCard(row: CardDetailRow): LinkedCardSummary {
  return {
    id: row.card_id,
    symbol: row.symbol,
    openedTradeDate: row.opened_trade_date,
    closedTradeDate: row.closed_trade_date,
  };
}

function aggregateAccountPositions(
  positions: CalculatedPosition[],
): CalculatedPosition {
  return {
    quantity: canonical(sum(positions.map((position) => position.quantity))),
    averageCost: weightedAverageCost(positions),
    realizedPnl: canonical(
      sum(positions.map((position) => position.realizedPnl)),
    ),
    totalCostBasis: canonical(
      sum(positions.map((position) => position.totalCostBasis)),
    ),
  };
}

function weightedAverageCost(positions: CalculatedPosition[]): string {
  const totalQuantity = sum(positions.map((position) => position.quantity));
  const totalCostBasis = sum(
    positions.map((position) => position.totalCostBasis),
  );

  return totalQuantity.isZero()
    ? "0"
    : canonical(totalCostBasis.div(totalQuantity));
}

function sum(values: string[]) {
  return values.reduce((total, value) => total.plus(value), decimal(0));
}
