import Link from "next/link";
import { NetWorthChart } from "@/components/dashboard/net-worth-chart";
import { ReviewQueue } from "@/components/dashboard/review-queue";
import { SummaryCards } from "@/components/dashboard/summary-cards";
import { withReadDatabase } from "./read-db";

export const dynamic = "force-dynamic";

export default function HomePage() {
  const dashboard = withReadDatabase(({ dashboard }) => dashboard.getDashboard());

  return (
    <main className="page-shell">
      <nav className="top-nav">
        <Link href="/cards">当前卡片</Link>
        <Link href="/cards/new">创建交易卡片</Link>
        <Link href="/history">历史归档</Link>
      </nav>
      <section className="journal-card panel" aria-labelledby="journal-title">
        <p className="eyebrow">本地数据</p>
        <h1 className="journal-title" id="journal-title">
          交易卡片
        </h1>
        <p className="summary">
          记录交易事实，保留当时逻辑，用账户快照和条件队列持续复盘。
        </p>
        <p className="status">
          <span className="status-dot" aria-hidden="true" />
          <span>仅在这台设备上运行</span>
        </p>
        <div className="action-row">
          <Link className="primary-link" href="/cards/new">
            创建交易卡片
          </Link>
        </div>
      </section>
      <SummaryCards
        snapshotTotals={dashboard.snapshotTotals}
        cnyTotal={dashboard.cnyTotal}
        missingFx={dashboard.missingFx}
        activeCardCount={dashboard.activeCards.length}
      />
      <NetWorthChart points={dashboard.netWorthSeries} />
      <ReviewQueue items={dashboard.reviewQueue} />
    </main>
  );
}
