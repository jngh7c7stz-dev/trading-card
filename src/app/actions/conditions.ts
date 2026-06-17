"use server";

import { z } from "zod";
import { createCondition } from "@/application/conditions/manage-condition";
import { formDataValue, revalidateQuietly, zodFieldErrors, type ActionResult } from "./result";
import { withActionDatabase } from "./repositories";

const conditionSchema = z.object({
  cardId: z.string().trim().min(1, "卡片 ID 不能为空"),
  category: z.enum(["INVALIDATION", "REDUCE", "EXIT", "REENTRY"], {
    error: "条件类型不支持",
  }),
  description: z.string().trim().min(1, "条件描述不能为空"),
  evidence: z.string().trim().optional(),
});

export async function createConditionAction(
  formData: FormData,
): Promise<ActionResult<{ conditionId: string }>> {
  const parsed = conditionSchema.safeParse({
    cardId: formDataValue(formData, "cardId"),
    category: formDataValue(formData, "category"),
    description: formDataValue(formData, "description"),
    evidence: formDataValue(formData, "evidence"),
  });

  if (!parsed.success) {
    return { ok: false, fieldErrors: zodFieldErrors(parsed.error) };
  }

  try {
    const result = withActionDatabase((context) =>
      createCondition({
        database: context.database,
        cardId: parsed.data.cardId,
        category: parsed.data.category,
        description: parsed.data.description,
        evidence: parsed.data.evidence || null,
        cards: context.cards,
        logic: context.logic,
        conditions: context.conditions,
        events: context.events,
        audit: context.audit,
      }),
    );
    revalidateQuietly(`/cards/${parsed.data.cardId}/edit`);

    return { ok: true, conditionId: result.id };
  } catch (error) {
    return {
      ok: false,
      formError: error instanceof Error ? error.message : "创建条件失败",
    };
  }
}

export async function createConditionFormAction(
  _previousState: ActionResult<{ conditionId: string }>,
  formData: FormData,
): Promise<ActionResult<{ conditionId: string }>> {
  return createConditionAction(formData);
}
