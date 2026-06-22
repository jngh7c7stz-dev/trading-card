import Link from "next/link";

export default function HomePage() {
  return (
    <main className="journal-shell page-shell">
      <section className="journal-card panel" aria-labelledby="journal-title">
        <p className="eyebrow">本地数据</p>
        <h1 className="journal-title" id="journal-title">
          交易卡片
        </h1>
        <p className="summary">
          记录交易事实，保留当时逻辑，持续复盘你的交易之路。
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
    </main>
  );
}
