"use server";

import { z } from "zod";
import { recordSnapshot } from "@/application/snapshots/record-snapshot";
import {
  formDataValue,
  revalidateQuietly,
  zodFieldErrors,
  type ActionResult,
} from "./result";
import { withActionDatabase } from "./repositories";

const snapshotSchema = z.object({
  accountId: z.string().trim().min(1, "账户 ID 不能为空"),
  accountName: z.string().trim().min(1, "账户名称不能为空"),
  broker: z.string().trim().min(1, "券商不能为空"),
  accountBaseCurrency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, "账户基准币种必须是 3 位大写代码"),
  snapshotDate: z
    .string()
    .trim()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "快照日期必须类似 2026-06-01"),
  netLiquidation: z
    .string()
    .trim()
    .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/, "账户净值必须是普通小数"),
  cash: z
    .string()
    .trim()
    .regex(/^-?(?:0|[1-9]\d*)(?:\.\d+)?$/, "现金必须是普通小数"),
  positionsValue: z
    .string()
    .trim()
    .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/, "持仓市值必须是普通小数"),
  currency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, "快照币种必须是 3 位大写代码"),
});

export async function recordSnapshotAction(
  formData: FormData,
): Promise<ActionResult<{ snapshotId: string }>> {
  const parsed = snapshotSchema.safeParse({
    accountId: formDataValue(formData, "accountId"),
    accountName: formDataValue(formData, "accountName"),
    broker: formDataValue(formData, "broker"),
    accountBaseCurrency: formDataValue(
      formData,
      "accountBaseCurrency",
    ).toUpperCase(),
    snapshotDate: formDataValue(formData, "snapshotDate"),
    netLiquidation: formDataValue(formData, "netLiquidation"),
    cash: formDataValue(formData, "cash"),
    positionsValue: formDataValue(formData, "positionsValue"),
    currency: formDataValue(formData, "currency").toUpperCase(),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    const snapshot = withActionDatabase((context) =>
      recordSnapshot({
        database: context.database,
        ...parsed.data,
        accounts: context.accounts,
        snapshots: context.snapshots,
        audit: context.audit,
      }),
    );
    revalidateQuietly("/");

    return { ok: true, snapshotId: snapshot.id };
  } catch (error) {
    return {
      ok: false,
      formError: error instanceof Error ? error.message : "记录快照失败",
    };
  }
}

export async function recordSnapshotFormAction(
  _previousState: ActionResult<{ snapshotId: string }>,
  formData: FormData,
): Promise<ActionResult<{ snapshotId: string }>> {
  return recordSnapshotAction(formData);
}
