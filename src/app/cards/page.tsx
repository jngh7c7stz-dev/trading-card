import Link from "next/link";
import { CardList } from "@/components/cards/card-list";
import { withReadDatabase } from "@/app/read-db";

export const dynamic = "force-dynamic";

export default function CardsPage() {
  const cards = withReadDatabase(({ query }) => query.listCards("OPEN"));

  return (
    <main className="page-shell">
      <nav className="top-nav">
        <Link href="/">首页</Link>
        <Link href="/cards/new">创建新卡片</Link>
        <Link href="/history">历史归档</Link>
      </nav>
      <section className="panel">
        <p className="eyebrow">当前持仓</p>
        <h1>交易卡片</h1>
        <p className="summary">这里列出仍在持仓中的卡片。</p>
        <CardList cards={cards} emptyText="暂无持仓中的卡片。" />
      </section>
    </main>
  );
}
