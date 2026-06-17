import type Database from "better-sqlite3";
import type {
  AccountRepository,
  NewBrokerAccountRecord,
  NewTradeRecord,
  TradeRepository,
} from "@/application/ports";
import type { BrokerAccount, Trade, TradeSide } from "@/domain/card";

interface AccountRow {
  id: string;
  name: string;
  broker: string;
  base_currency: string;
  created_at: string;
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

export class SqliteAccountRepository implements AccountRepository {
  constructor(private readonly database: Database.Database) {}

  get(id: string): BrokerAccount | null {
    const row = this.database
      .prepare<[string], AccountRow>(
        `SELECT id, name, broker, base_currency, created_at
         FROM broker_accounts
         WHERE id = ?`,
      )
      .get(id);

    return row ? mapAccount(row) : null;
  }

  create(input: NewBrokerAccountRecord): BrokerAccount {
    this.database
      .prepare(
        `INSERT INTO broker_accounts (
          id, name, broker, base_currency, created_at
        ) VALUES (?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.name,
        input.broker,
        input.baseCurrency,
        input.createdAt,
      );

    const account = this.get(input.id);
    if (!account) {
      throw new Error("failed to create broker account");
    }
    return account;
  }
}

export class SqliteTradeRepository implements TradeRepository {
  constructor(private readonly database: Database.Database) {}

  append(input: NewTradeRecord): Trade {
    this.database
      .prepare(
        `INSERT INTO trades (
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
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(
        input.id,
        input.cardId,
        input.accountId,
        input.side,
        input.quantity,
        input.price,
        input.fee,
        input.currency,
        input.tradeDate,
        input.occurredAtUtc,
        input.brokerTimestamp,
        input.brokerTimezone,
        input.createdAt,
      );

    return input;
  }

  listForCard(cardId: string): Trade[] {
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

  listForCardAccount(cardId: string, accountId: string): Trade[] {
    return this.database
      .prepare<[string, string], TradeRow>(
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
           AND account_id = ?
         ORDER BY occurred_at_utc, rowid`,
      )
      .all(cardId, accountId)
      .map(mapTrade);
  }
}

function mapAccount(row: AccountRow): BrokerAccount {
  return {
    id: row.id,
    name: row.name,
    broker: row.broker,
    baseCurrency: row.base_currency,
    createdAt: row.created_at,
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
