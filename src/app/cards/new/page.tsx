import Link from "next/link";
import { NewCardForm } from "@/components/cards/new-card-form";

export default function NewCardPage() {
  return (
    <main className="page-shell">
      <nav className="top-nav">
        <Link href="/">首页</Link>
      </nav>
      <section className="panel">
        <p className="eyebrow">手动录入</p>
        <h1>创建交易卡片</h1>
        <p className="summary">
          先记录这轮交易的标的、类型和核心逻辑。后续买卖、条件和复盘都会挂在这张卡片下面。
        </p>
        <NewCardForm />
      </section>
    </main>
  );
}
