"use client";

import { useActionState } from "react";
import { createConditionFormAction } from "@/app/actions/conditions";
import type { ActionResult } from "@/app/actions/result";

const initialState: ActionResult<{ conditionId: string }> = { ok: false };

export function ConditionEditor({ cardId }: { cardId: string }) {
  const [state, formAction, pending] = useActionState(
    createConditionFormAction,
    initialState,
  );

  return (
    <form className="form-grid" action={formAction}>
      <input type="hidden" name="cardId" value={cardId} />
      <label className="field">
        <span>条件类型</span>
        <select name="category" defaultValue="INVALIDATION" required>
          <option value="INVALIDATION">逻辑失效条件</option>
          <option value="REDUCE">允许减仓条件</option>
          <option value="EXIT">允许清仓条件</option>
          <option value="REENTRY">重新买入条件</option>
        </select>
      </label>
      <label className="field field-wide">
        <span>条件描述</span>
        <textarea
          name="description"
          rows={3}
          placeholder="条件必须足够具体，之后才能复盘是否触发"
          aria-invalid={!state.ok && state.fieldErrors?.description ? true : undefined}
          required
        />
        {!state.ok && state.fieldErrors?.description ? (
          <span className="field-error">
            {state.fieldErrors.description.join("；")}
          </span>
        ) : null}
      </label>
      <label className="field field-wide">
        <span>当前依据</span>
        <textarea name="evidence" rows={3} />
      </label>
      {!state.ok && state.formError ? (
        <p className="form-error field-wide">{state.formError}</p>
      ) : null}
      {state.ok ? (
        <p className="form-success field-wide">已添加条件：{state.conditionId}</p>
      ) : null}
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "写入中..." : "添加条件"}
      </button>
    </form>
  );
}
