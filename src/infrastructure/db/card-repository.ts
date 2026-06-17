import type Database from "better-sqlite3";
import type {
  CardRepository,
  LogicRepository,
  NewCardRecord,
  NewLogicVersion,
  NewSecurityRecord,
  SecurityRepository,
} from "@/application/ports";
import type {
  LogicVersion,
  Market,
  Security,
  TradingCard,
} from "@/domain/card";

interface SecurityRow {
  id: string;
  symbol: string;
  name: string;
  market: Market;
  exchange_timezone: string;
  currency: string;
  created_at: string;
}

interface CardRow {
  id: string;
  security_id: string;
  trade_type: TradingCard["tradeType"];
  status: TradingCard["status"];
  opened_trade_date: string;
  closed_trade_date: string | null;
  previous_card_id: string | null;
  created_at: string;
  updated_at: string;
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

export class SqliteSecurityRepository implements SecurityRepository {
  constructor(private readonly database: Database.Database) {}

  findByMarketAndSymbol(market: Market, symbol: string): Security | null {
    const row = this.database
      .prepare<[Market, string], SecurityRow>(
        `SELECT id, symbol, name, market, exchange_timezone, currency, created_at
         FROM securities
         WHERE market = ? AND symbol = ?`,
      )
      .get(market, symbol);

    return row ? mapSecurity(row) : null;
  }

  get(id: string): Security | null {
    const row = this.database
      .prepare<[string], SecurityRow>(
        `SELECT id, symbol, name, market, exchange_timezone, currency, created_at
         FROM securities
         WHERE id = ?`,
      )
      .get(id);

    return row ? mapSecurity(row) : null;
  }

  create(input: NewSecurityRecord): Security {
    this.database
      .prepare(
        `INSERT INTO securities (
          id, symbol, name, market, exchange_timezone, currency, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.symbol,
        input.name,
        input.market,
        input.exchangeTimezone,
        input.currency,
        input.createdAt,
      );

    return {
      id: input.id,
      symbol: input.symbol,
      name: input.name,
      market: input.market,
      exchangeTimezone: input.exchangeTimezone,
      currency: input.currency,
      createdAt: input.createdAt,
    };
  }
}

export class SqliteCardRepository implements CardRepository {
  constructor(private readonly database: Database.Database) {}

  create(input: NewCardRecord): TradingCard {
    this.database
      .prepare(
        `INSERT INTO trading_cards (
          id,
          security_id,
          trade_type,
          status,
          opened_trade_date,
          closed_trade_date,
          previous_card_id,
          created_at,
          updated_at
        ) VALUES (?, ?, ?, ?, ?, NULL, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.securityId,
        input.tradeType,
        input.status,
        input.openedTradeDate,
        input.previousCardId,
        input.createdAt,
        input.updatedAt,
      );

    const card = this.get(input.id);
    if (!card) {
      throw new Error("failed to create trading card");
    }
    return card;
  }

  get(id: string): TradingCard | null {
    const row = this.database
      .prepare<[string], CardRow>(
        `SELECT
          id,
          security_id,
          trade_type,
          status,
          opened_trade_date,
          closed_trade_date,
          previous_card_id,
          created_at,
          updated_at
         FROM trading_cards
         WHERE id = ?`,
      )
      .get(id);

    return row ? mapCard(row) : null;
  }

  archive(
    id: string,
    closedTradeDate: string,
    updatedAt: string,
  ): TradingCard {
    const result = this.database
      .prepare(
        `UPDATE trading_cards
         SET status = 'ARCHIVED',
             closed_trade_date = ?,
             updated_at = ?
         WHERE id = ?
           AND status = 'OPEN'`,
      )
      .run(closedTradeDate, updatedAt, id);

    if (result.changes === 0) {
      throw new Error("open card not found");
    }

    const card = this.get(id);
    if (!card) {
      throw new Error("card not found");
    }
    return card;
  }
}

export class SqliteLogicRepository implements LogicRepository {
  constructor(private readonly database: Database.Database) {}

  append(input: NewLogicVersion): LogicVersion {
    this.database
      .prepare(
        `INSERT INTO logic_versions (
          id,
          card_id,
          version,
          core_thesis,
          priced_in,
          potential_surprise,
          change_reason,
          effective_at,
          confirmed_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.cardId,
        input.version,
        input.coreThesis,
        input.pricedIn,
        input.potentialSurprise,
        input.changeReason,
        input.effectiveAt,
        input.confirmedAt,
      );

    const latest = this.latest(input.cardId);
    if (!latest || latest.id !== input.id) {
      throw new Error("failed to append logic version");
    }
    return latest;
  }

  latest(cardId: string): LogicVersion | null {
    const row = this.database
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
         ORDER BY version DESC
         LIMIT 1`,
      )
      .get(cardId);

    return row ? mapLogic(row) : null;
  }

  list(cardId: string): LogicVersion[] {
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
}

function mapSecurity(row: SecurityRow): Security {
  return {
    id: row.id,
    symbol: row.symbol,
    name: row.name,
    market: row.market,
    exchangeTimezone: row.exchange_timezone,
    currency: row.currency,
    createdAt: row.created_at,
  };
}

function mapCard(row: CardRow): TradingCard {
  return {
    id: row.id,
    securityId: row.security_id,
    tradeType: row.trade_type,
    status: row.status,
    openedTradeDate: row.opened_trade_date,
    closedTradeDate: row.closed_trade_date,
    previousCardId: row.previous_card_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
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
