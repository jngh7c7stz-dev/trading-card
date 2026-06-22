import type Database from "better-sqlite3";
import { calculatePosition, type CalculatedPosition } from "@/domain/accounting";
import { canonical, decimal } from "@/domain/decimal";
import type {
  CardEvent,
  ConditionCategory,
  ConditionStatus,
  Trade,
  TradeSide,
} from "@/domain/card";
import { buildNetWorthSeries, type NetWorthPoint } from "@/application/snapshots/record-snapshot";
import { SqliteCardQuery, type CardSummary } from "./card-query";

export interface DashboardCurrencyTotal {
  currency: string;
  netLiquidation: string;
  lastSnapshotDate: string;
}

export interface DashboardPosition {
  cardId: string;
  symbol: string;
  accountId: string;
  accountName: string;
  broker: string;
  position: CalculatedPosition;
}

export interface ReviewQueueItem {
  conditionId: string;
  cardId: string;
  symbol: string;
  category: ConditionCategory;
  status: Extract<ConditionStatus, "NEAR_TRIGGER" | "TRIGGERED">;
  description: string;
  evidence: string | null;
  updatedAt: string;
}

export interface DashboardReadModel {
  snapshotTotals: DashboardCurrencyTotal[];
  cnyTotal: string | null;
  missingFx: string[];
  activeCards: CardSummary[];
  positions: DashboardPosition[];
  netWorthSeries: NetWorthPoint[];
  recentEvents: CardEvent[];
  reviewQueue: ReviewQueueItem[];
}

interface LatestSnapshotRow {
  account_id: string;
  currency: string;
  snapshot_date: string;
  net_liquidation: string;
}

interface SnapshotPointRow {
  snapshot_date: string;
  cny_value: string | null;
}

interface PositionRow {
  card_id: string;
  symbol: string;
  account_id: string;
  account_name: string;
  broker: string;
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

interface EventRow {
  id: string;
  card_id: string;
  kind: string;
  occurred_at: string;
  recorded_at: string;
  summary: string;
  payload_json: string | null;
}

interface ReviewQueueRow {
  condition_id: string;
  card_id: string;
  symbol: string;
  category: ConditionCategory;
  status: Extract<ConditionStatus, "NEAR_TRIGGER" | "TRIGGERED">;
  description: string;
  evidence: string | null;
  updated_at: string;
}

export class SqliteDashboardQuery {
  constructor(private readonly database: Database.Database) {}

  getDashboard(): DashboardReadModel {
    const latestSnapshots = this.latestSnapshots();
    const snapshotTotals = aggregateSnapshotTotals(latestSnapshots);
    const missingFx = snapshotTotals
      .filter((total) => total.currency !== "CNY")
      .map((total) => total.currency);

    return {
      snapshotTotals,
      cnyTotal: null,
      missingFx,
      activeCards: new SqliteCardQuery(this.database).listCards("OPEN"),
      positions: this.positions(),
      netWorthSeries: missingFx.length > 0 ? [] : this.netWorthSeries(),
      recentEvents: this.recentEvents(),
      reviewQueue: this.reviewQueue(),
    };
  }

  private latestSnapshots(): LatestSnapshotRow[] {
    return this.database
      .prepare<[], LatestSnapshotRow>(
        `SELECT
          s.account_id,
          s.currency,
          s.snapshot_date,
          s.net_liquidation
         FROM account_snapshots s
         JOIN (
           SELECT account_id, MAX(snapshot_date) AS latest_date
           FROM account_snapshots
           GROUP BY account_id
         ) latest
           ON latest.account_id = s.account_id
          AND latest.latest_date = s.snapshot_date
         ORDER BY s.snapshot_date DESC, s.account_id`,
      )
      .all();
  }

  private netWorthSeries(): NetWorthPoint[] {
    const rows = this.database
      .prepare<[], SnapshotPointRow>(
        `SELECT
          s.snapshot_date,
          SUM(CAST(s.net_liquidation AS REAL)) AS cny_value
         FROM account_snapshots s
         WHERE s.currency = 'CNY'
         GROUP BY s.snapshot_date
         ORDER BY s.snapshot_date`,
      )
      .all();

    return buildNetWorthSeries(
      rows
        .filter((row): row is SnapshotPointRow & { cny_value: string } =>
          row.cny_value !== null,
        )
        .map((row) => ({
          date: row.snapshot_date,
          cnyValue: row.cny_value,
        })),
    );
  }

  private positions(): DashboardPosition[] {
    const rows = this.database
      .prepare<[], PositionRow>(
        `SELECT DISTINCT
          t.card_id,
          s.symbol,
          t.account_id,
          a.name AS account_name,
          a.broker
         FROM trades t
         JOIN trading_cards c ON c.id = t.card_id
         JOIN securities s ON s.id = c.security_id
         JOIN broker_accounts a ON a.id = t.account_id
         WHERE c.status = 'OPEN'
         ORDER BY s.symbol, a.name, t.account_id`,
      )
      .all();

    return rows.map((row) => ({
      cardId: row.card_id,
      symbol: row.symbol,
      accountId: row.account_id,
      accountName: row.account_name,
      broker: row.broker,
      position: calculatePosition(
        this.tradesForCardAccount(row.card_id, row.account_id),
      ),
    }));
  }

  private tradesForCardAccount(cardId: string, accountId: string): Trade[] {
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

  private recentEvents(): CardEvent[] {
    return this.database
      .prepare<[], EventRow>(
        `SELECT
          id,
          card_id,
          kind,
          occurred_at,
          recorded_at,
          summary,
          payload_json
         FROM card_events
         ORDER BY recorded_at DESC, rowid DESC
         LIMIT 12`,
      )
      .all()
      .map(mapEvent);
  }

  private reviewQueue(): ReviewQueueItem[] {
    return this.database
      .prepare<[], ReviewQueueRow>(
        `SELECT
          co.id AS condition_id,
          co.card_id,
          s.symbol,
          co.category,
          co.status,
          co.description,
          co.evidence,
          co.updated_at
         FROM conditions co
         JOIN trading_cards c ON c.id = co.card_id
         JOIN securities s ON s.id = c.security_id
         WHERE c.status = 'OPEN'
           AND co.status IN ('NEAR_TRIGGER', 'TRIGGERED')
         ORDER BY co.updated_at DESC, co.rowid DESC`,
      )
      .all()
      .map((row) => ({
        conditionId: row.condition_id,
        cardId: row.card_id,
        symbol: row.symbol,
        category: row.category,
        status: row.status,
        description: row.description,
        evidence: row.evidence,
        updatedAt: row.updated_at,
      }));
  }
}

function aggregateSnapshotTotals(
  snapshots: LatestSnapshotRow[],
): DashboardCurrencyTotal[] {
  const totals = new Map<
    string,
    { value: ReturnType<typeof decimal>; lastSnapshotDate: string }
  >();

  for (const snapshot of snapshots) {
    const existing = totals.get(snapshot.currency) ?? {
      value: decimal(0),
      lastSnapshotDate: snapshot.snapshot_date,
    };
    existing.value = existing.value.plus(snapshot.net_liquidation);
    if (snapshot.snapshot_date > existing.lastSnapshotDate) {
      existing.lastSnapshotDate = snapshot.snapshot_date;
    }
    totals.set(snapshot.currency, existing);
  }

  return Array.from(totals.entries())
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([currency, total]) => ({
      currency,
      netLiquidation: canonical(total.value),
      lastSnapshotDate: total.lastSnapshotDate,
    }));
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
