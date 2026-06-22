import type { DashboardCurrencyTotal } from "@/infrastructure/db/dashboard-query";

export function SummaryCards({
  snapshotTotals,
  cnyTotal,
  missingFx,
  activeCardCount,
}: {
  snapshotTotals: DashboardCurrencyTotal[];
  cnyTotal: string | null;
  missingFx: string[];
  activeCardCount: number;
}) {
  return (
    <section className="dashboard-grid" aria-label="账户概览">
      <article className="metric-card">
        <p className="eyebrow">券商快照</p>
        <h2>确认账户值</h2>
        {snapshotTotals.length === 0 ? (
          <p className="muted">还没有录入账户快照。</p>
        ) : (
          <dl className="mini-stats">
            {snapshotTotals.map((total) => (
              <div key={total.currency}>
                <dt>{total.currency}</dt>
                <dd>{total.netLiquidation}</dd>
                <dd className="muted">更新于 {total.lastSnapshotDate}</dd>
              </div>
            ))}
          </dl>
        )}
      </article>
      <article className="metric-card">
        <p className="eyebrow">系统估算</p>
        <h2>CNY 合计</h2>
        <p className="metric-value">{cnyTotal ?? "不可计算"}</p>
        {missingFx.length > 0 ? (
          <p className="muted">缺少汇率：{missingFx.join(", ")}</p>
        ) : (
          <p className="muted">汇率完整时才显示合计。</p>
        )}
      </article>
      <article className="metric-card">
        <p className="eyebrow">活跃卡片</p>
        <h2>{activeCardCount}</h2>
        <p className="muted">当前仍在跟踪的交易卡片。</p>
      </article>
    </section>
  );
}
