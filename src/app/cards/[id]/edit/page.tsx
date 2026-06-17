import Link from "next/link";
import { ConditionEditor } from "@/components/conditions/condition-editor";
import { TradeForm } from "@/components/trades/trade-form";

export default async function EditCardPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  return (
    <main className="page-shell">
      <nav className="top-nav">
        <Link href="/">首页</Link>
        <Link href="/cards/new">创建新卡片</Link>
      </nav>
      <section className="panel">
        <p className="eyebrow">卡片维护</p>
        <h1>更新交易卡片</h1>
        <p className="summary">卡片 ID：{id}</p>
      </section>
      <section className="panel">
        <h2>记录交易</h2>
        <TradeForm cardId={id} />
      </section>
      <section className="panel">
        <h2>维护条件</h2>
        <ConditionEditor cardId={id} />
      </section>
    </main>
  );
}
