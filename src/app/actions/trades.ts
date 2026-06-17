"use server";

import { z } from "zod";
import { recordTrade } from "@/application/trades/record-trade";
import { formDataValue, revalidateQuietly, zodFieldErrors, type ActionResult } from "./result";
import { withActionDatabase } from "./repositories";

const tradeSchema = z.object({
  cardId: z.string().trim().min(1, "卡片 ID 不能为空"),
  accountId: z.string().trim().min(1, "账户 ID 不能为空"),
  accountName: z.string().trim().min(1, "账户名称不能为空"),
  broker: z.string().trim().min(1, "券商不能为空"),
  accountBaseCurrency: z
    .string()
    .trim()
    .regex(/^[A-Z]{3}$/, "账户基准币种必须是 3 位大写代码"),
  side: z.enum(["BUY", "SELL"], { error: "交易方向不支持" }),
  quantity: z
    .string()
    .trim()
    .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/, "数量必须是普通小数"),
  price: z
    .string()
    .trim()
    .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/, "价格必须是普通小数"),
  fee: z
    .string()
    .trim()
    .regex(/^(?:0|[1-9]\d*)(?:\.\d+)?$/, "费用必须是普通小数"),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "交易币种必须是 3 位大写代码"),
  occurredAtUtc: z
    .string()
    .trim()
    .regex(
      /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?Z$/,
      "UTC 成交时间必须类似 2026-06-17T14:30:00.000Z",
    ),
  brokerTimestamp: z.string().trim().min(1, "券商原始时间不能为空"),
  brokerTimezone: z.string().trim().min(1, "券商时区不能为空"),
});

export async function recordTradeAction(
  formData: FormData,
): Promise<ActionResult<{ tradeId: string; archivedCardId: string | null }>> {
  const parsed = tradeSchema.safeParse({
    cardId: formDataValue(formData, "cardId"),
    accountId: formDataValue(formData, "accountId"),
    accountName: formDataValue(formData, "accountName"),
    broker: formDataValue(formData, "broker"),
    accountBaseCurrency: formDataValue(formData, "accountBaseCurrency").toUpperCase(),
    side: formDataValue(formData, "side"),
    quantity: formDataValue(formData, "quantity"),
    price: formDataValue(formData, "price"),
    fee: formDataValue(formData, "fee"),
    currency: formDataValue(formData, "currency").toUpperCase(),
    occurredAtUtc: formDataValue(formData, "occurredAtUtc"),
    brokerTimestamp: formDataValue(formData, "brokerTimestamp"),
    brokerTimezone: formDataValue(formData, "brokerTimezone"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    const result = withActionDatabase((context) =>
      recordTrade({
        database: context.database,
        ...parsed.data,
        cards: context.cards,
        securities: context.securities,
        accounts: context.accounts,
        trades: context.trades,
        events: context.events,
        audit: context.audit,
      }),
    );
    revalidateQuietly(`/cards/${parsed.data.cardId}/edit`);
    revalidateQuietly("/");

    return {
      ok: true,
      tradeId: result.trade.id,
      archivedCardId: result.archivedCardId,
    };
  } catch (error) {
    return {
      ok: false,
      formError: error instanceof Error ? error.message : "记录交易失败",
    };
  }
}

export async function recordTradeFormAction(
  _previousState: ActionResult<{
    tradeId: string;
    archivedCardId: string | null;
  }>,
  formData: FormData,
): Promise<ActionResult<{ tradeId: string; archivedCardId: string | null }>> {
  return recordTradeAction(formData);
}
