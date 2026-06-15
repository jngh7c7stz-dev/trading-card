export default function HomePage() {
  return (
    <main className="journal-shell">
      <section className="journal-card" aria-labelledby="journal-title">
        <p className="eyebrow">本地数据</p>
        <h1 id="journal-title">交易卡片</h1>
        <p className="summary">记录交易事实，保留当时逻辑，持续复盘。</p>
        <div className="status" aria-label="应用状态">
          <span className="status-dot" aria-hidden="true" />
          <span>仅在这台设备上运行</span>
        </div>
      </section>
    </main>
  );
}
