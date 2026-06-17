"use client";

import { useActionState } from "react";
import { recordTradeFormAction } from "@/app/actions/trades";
import type { ActionResult } from "@/app/actions/result";

const initialState: ActionResult<{
  tradeId: string;
  archivedCardId: string | null;
}> = { ok: false };

export function TradeForm({ cardId }: { cardId: string }) {
  const [state, formAction, pending] = useActionState(
    recordTradeFormAction,
    initialState,
  );
  const errors = state.ok ? undefined : state.fieldErrors;

  return (
    <form className="form-grid" action={formAction}>
      <input type="hidden" name="cardId" value={cardId} />
      <Field label="账户 ID" name="accountId" error={errors?.accountId} required />
      <Field
        label="账户名称"
        name="accountName"
        error={errors?.accountName}
        required
      />
      <Field label="券商" name="broker" error={errors?.broker} required />
      <Field
        label="账户基准币种"
        name="accountBaseCurrency"
        placeholder="USD / CNY / HKD"
        error={errors?.accountBaseCurrency}
        required
      />
      <label className="field">
        <span>方向</span>
        <select
          name="side"
          defaultValue=""
          aria-invalid={errors?.side ? true : undefined}
          required
        >
          <option value="" disabled>
            请选择方向
          </option>
          <option value="BUY">买入</option>
          <option value="SELL">卖出</option>
        </select>
        {errors?.side ? <ErrorList errors={errors.side} /> : null}
      </label>
      <Field
        label="数量"
        name="quantity"
        inputMode="decimal"
        error={errors?.quantity}
        required
      />
      <Field
        label="价格"
        name="price"
        inputMode="decimal"
        error={errors?.price}
        required
      />
      <Field
        label="费用"
        name="fee"
        placeholder="没有费用也请填 0"
        inputMode="decimal"
        error={errors?.fee}
        required
      />
      <Field
        label="交易币种"
        name="currency"
        placeholder="USD / CNY / HKD"
        error={errors?.currency}
        required
      />
      <Field
        label="UTC 成交时间"
        name="occurredAtUtc"
        placeholder="2026-06-17T14:30:00.000Z"
        error={errors?.occurredAtUtc}
        required
      />
      <Field
        label="券商原始时间"
        name="brokerTimestamp"
        placeholder="2026-06-17 10:30:00"
        error={errors?.brokerTimestamp}
        required
      />
      <Field
        label="券商时区"
        name="brokerTimezone"
        placeholder="America/New_York"
        error={errors?.brokerTimezone}
        required
      />
      <p className="form-hint field-wide">
        提交前请确认：账户、方向、数量、价格、费用、币种、券商时间和 UTC 时间均来自你已确认的交易记录。
      </p>
      {!state.ok && state.formError ? (
        <p className="form-error field-wide">{state.formError}</p>
      ) : null}
      {state.ok ? (
        <p className="form-success field-wide">已写入交易：{state.tradeId}</p>
      ) : null}
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "写入中..." : "确认写入交易"}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  defaultValue,
  placeholder,
  inputMode,
  error,
  required,
}: {
  label: string;
  name: string;
  defaultValue?: string;
  placeholder?: string;
  inputMode?: "decimal";
  error?: string[];
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        name={name}
        defaultValue={defaultValue}
        placeholder={placeholder}
        inputMode={inputMode}
        aria-invalid={error ? true : undefined}
        required={required}
      />
      {error ? <ErrorList errors={error} /> : null}
    </label>
  );
}

function ErrorList({ errors }: { errors: string[] }) {
  return <span className="field-error">{errors.join("；")}</span>;
}
