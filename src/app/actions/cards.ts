"use server";

import { z } from "zod";
import { createCard } from "@/application/cards/create-card";
import { formDataValue, revalidateQuietly, zodFieldErrors, type ActionResult } from "./result";
import { withActionDatabase } from "./repositories";

const cardSchema = z.object({
  symbol: z.string().trim().min(1, "股票代码不能为空"),
  securityName: z.string().trim().min(1, "股票名称不能为空"),
  market: z.enum(["CN", "HK", "US"], { error: "市场不支持" }),
  exchangeTimezone: z.string().trim().min(1, "交易所时区不能为空"),
  currency: z.string().trim().regex(/^[A-Z]{3}$/, "币种必须是 3 位大写代码"),
  tradeType: z.enum(["FUNDAMENTAL", "TREND", "EVENT"], {
    error: "交易类型不支持",
  }),
  openedTradeDate: z.string().trim().min(1, "建仓交易日不能为空"),
  coreThesis: z.string().trim().min(1, "核心逻辑不能为空"),
  pricedIn: z.string().trim().min(1, "市场已预期内容不能为空"),
  potentialSurprise: z.string().trim().min(1, "未来超预期内容不能为空"),
});

export async function createCardAction(
  formData: FormData,
): Promise<ActionResult<{ cardId: string }>> {
  const parsed = cardSchema.safeParse({
    symbol: formDataValue(formData, "symbol"),
    securityName: formDataValue(formData, "securityName"),
    market: formDataValue(formData, "market"),
    exchangeTimezone: formDataValue(formData, "exchangeTimezone"),
    currency: formDataValue(formData, "currency").toUpperCase(),
    tradeType: formDataValue(formData, "tradeType"),
    openedTradeDate: formDataValue(formData, "openedTradeDate"),
    coreThesis: formDataValue(formData, "coreThesis"),
    pricedIn: formDataValue(formData, "pricedIn"),
    potentialSurprise: formDataValue(formData, "potentialSurprise"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    const result = withActionDatabase((context) =>
      createCard({
        database: context.database,
        symbol: parsed.data.symbol,
        securityName: parsed.data.securityName,
        market: parsed.data.market,
        exchangeTimezone: parsed.data.exchangeTimezone,
        currency: parsed.data.currency,
        tradeType: parsed.data.tradeType,
        openedTradeDate: parsed.data.openedTradeDate,
        coreThesis: parsed.data.coreThesis,
        pricedIn: parsed.data.pricedIn,
        potentialSurprise: parsed.data.potentialSurprise,
        changeReason: "手动创建卡片",
        effectiveAt: new Date().toISOString(),
        previousCardId: null,
        cards: context.cards,
        logic: context.logic,
        securities: context.securities,
        events: context.events,
        audit: context.audit,
      }),
    );
    revalidateQuietly("/");
    revalidateQuietly("/cards/new");
    revalidateQuietly(`/cards/${result.card.id}/edit`);

    return { ok: true, cardId: result.card.id };
  } catch (error) {
    return {
      ok: false,
      formError: error instanceof Error ? error.message : "创建卡片失败",
    };
  }
}

export async function createCardFormAction(
  _previousState: ActionResult<{ cardId: string }>,
  formData: FormData,
): Promise<ActionResult<{ cardId: string }>> {
  return createCardAction(formData);
}
