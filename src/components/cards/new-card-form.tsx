"use client";

import { useActionState } from "react";
import { createCardFormAction } from "@/app/actions/cards";
import type { ActionResult } from "@/app/actions/result";

const initialState: ActionResult<{ cardId: string }> = { ok: false };

export function NewCardForm() {
  const [state, formAction, pending] = useActionState(
    createCardFormAction,
    initialState,
  );

  return (
    <form className="form-grid" action={formAction}>
      <Field
        label="股票代码"
        name="symbol"
        placeholder="AAPL"
        error={state.ok ? undefined : state.fieldErrors?.symbol}
        required
      />
      <Field
        label="股票名称"
        name="securityName"
        placeholder="Apple Inc."
        error={state.ok ? undefined : state.fieldErrors?.securityName}
        required
      />
      <label className="field">
        <span>市场</span>
        <select name="market" defaultValue="US" required>
          <option value="US">美股</option>
          <option value="HK">港股</option>
          <option value="CN">A 股</option>
        </select>
      </label>
      <Field
        label="交易所时区"
        name="exchangeTimezone"
        defaultValue="America/New_York"
        error={state.ok ? undefined : state.fieldErrors?.exchangeTimezone}
        required
      />
      <Field
        label="币种"
        name="currency"
        defaultValue="USD"
        error={state.ok ? undefined : state.fieldErrors?.currency}
        required
      />
      <label className="field">
        <span>交易类型</span>
        <select name="tradeType" defaultValue="FUNDAMENTAL" required>
          <option value="FUNDAMENTAL">基本面持有</option>
          <option value="TREND">趋势交易</option>
          <option value="EVENT">事件交易</option>
        </select>
        {!state.ok && state.fieldErrors?.tradeType ? (
          <ErrorList errors={state.fieldErrors.tradeType} />
        ) : null}
      </label>
      <Field
        label="建仓交易日"
        name="openedTradeDate"
        type="date"
        error={state.ok ? undefined : state.fieldErrors?.openedTradeDate}
        required
      />
      <TextArea
        label="核心逻辑"
        name="coreThesis"
        placeholder="我为什么要做这轮交易？"
        error={state.ok ? undefined : state.fieldErrors?.coreThesis}
        required
      />
      <TextArea
        label="市场目前已经预期了什么"
        name="pricedIn"
        error={state.ok ? undefined : state.fieldErrors?.pricedIn}
        required
      />
      <TextArea
        label="未来还可能超预期什么"
        name="potentialSurprise"
        error={state.ok ? undefined : state.fieldErrors?.potentialSurprise}
        required
      />
      {!state.ok && state.formError ? (
        <p className="form-error field-wide">{state.formError}</p>
      ) : null}
      {state.ok ? (
        <p className="form-success field-wide">已创建卡片：{state.cardId}</p>
      ) : null}
      <button className="primary-button" type="submit" disabled={pending}>
        {pending ? "写入中..." : "创建卡片"}
      </button>
    </form>
  );
}

function Field({
  label,
  name,
  type = "text",
  placeholder,
  defaultValue,
  error,
  required,
}: {
  label: string;
  name: string;
  type?: string;
  placeholder?: string;
  defaultValue?: string;
  error?: string[];
  required?: boolean;
}) {
  return (
    <label className="field">
      <span>{label}</span>
      <input
        name={name}
        type={type}
        placeholder={placeholder}
        defaultValue={defaultValue}
        aria-invalid={error ? true : undefined}
        required={required}
      />
      {error ? <ErrorList errors={error} /> : null}
    </label>
  );
}

function TextArea({
  label,
  name,
  placeholder,
  error,
  required,
}: {
  label: string;
  name: string;
  placeholder?: string;
  error?: string[];
  required?: boolean;
}) {
  return (
    <label className="field field-wide">
      <span>{label}</span>
      <textarea
        name={name}
        rows={3}
        placeholder={placeholder}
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
