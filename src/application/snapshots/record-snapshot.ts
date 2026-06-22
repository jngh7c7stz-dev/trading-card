import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { z } from "zod";
import type {
  AccountRepository,
  AuditRepository,
  SnapshotRepository,
} from "@/application/ports";
import { canonical } from "@/domain/decimal";
import type { AccountSnapshot } from "@/domain/card";
import { parseTradeDate } from "@/application/cards/trade-date";

const decimalString = z
  .string()
  .trim()
  .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/);

const signedDecimalString = z
  .string()
  .trim()
  .regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/);

const recordSnapshotSchema = z.object({
  database: z.custom<Database.Database>(),
  accountId: z.string().trim().min(1),
  accountName: z.string().trim().min(1),
  broker: z.string().trim().min(1),
  accountBaseCurrency: z.string().trim().regex(/^[A-Z]{3}$/),
  snapshotDate: z.string().trim().min(1),
  netLiquidation: decimalString,
  cash: signedDecimalString,
  positionsValue: decimalString,
  currency: z.string().trim().regex(/^[A-Z]{3}$/),
});

export interface RecordSnapshotInput
  extends z.infer<typeof recordSnapshotSchema> {
  accounts: AccountRepository;
  snapshots: SnapshotRepository;
  audit: AuditRepository;
  now?: () => string;
}

export interface NetWorthPointInput {
  date: string;
  cnyValue: string;
}

export interface NetWorthPoint {
  date: string;
  value: string;
  kind: "BROKER_SNAPSHOT";
}

export function buildNetWorthSeries(
  points: NetWorthPointInput[],
): NetWorthPoint[] {
  return points
    .slice()
    .sort((left, right) => left.date.localeCompare(right.date))
    .map((point) => ({
      date: point.date,
      value: canonical(point.cnyValue),
      kind: "BROKER_SNAPSHOT",
    }));
}

export function recordSnapshot(
  input: RecordSnapshotInput,
): AccountSnapshot {
  const normalized = validateRecordSnapshot(input);
  const getNow = input.now ?? (() => new Date().toISOString());

  const transaction = input.database.transaction(() => {
    const recordedAt = getNow();
    const account =
      input.accounts.get(normalized.accountId) ??
      input.accounts.create({
        id: normalized.accountId,
        name: normalized.accountName,
        broker: normalized.broker,
        baseCurrency: normalized.accountBaseCurrency,
        createdAt: recordedAt,
      });
    const previous = input.snapshots.getForAccountDate(
      account.id,
      normalized.snapshotDate,
    );
    const snapshot = input.snapshots.upsert({
      id: randomUUID(),
      accountId: account.id,
      snapshotDate: normalized.snapshotDate,
      netLiquidation: canonical(normalized.netLiquidation),
      cash: canonical(normalized.cash),
      positionsValue: canonical(normalized.positionsValue),
      currency: normalized.currency,
      createdAt: recordedAt,
    });

    input.audit.append({
      id: randomUUID(),
      entityType: "account_snapshot",
      entityId: snapshot.id,
      action: previous ? "SNAPSHOT_UPDATED" : "SNAPSHOT_RECORDED",
      beforeJson: previous ? JSON.stringify(previous) : null,
      afterJson: JSON.stringify(snapshot),
      occurredAt: recordedAt,
    });

    return snapshot;
  });

  return transaction.immediate();
}

function validateRecordSnapshot(input: RecordSnapshotInput) {
  const parsed = recordSnapshotSchema.parse(input);
  parseTradeDate(parsed.snapshotDate, "snapshot date");

  return {
    ...parsed,
    accountBaseCurrency: parsed.accountBaseCurrency.toUpperCase(),
    currency: parsed.currency.toUpperCase(),
  };
}
