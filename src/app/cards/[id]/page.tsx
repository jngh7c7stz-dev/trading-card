import Link from "next/link";
import { notFound } from "next/navigation";
import { CardDetailView } from "@/components/cards/card-detail-view";
import { withReadDatabase } from "@/app/read-db";

export const dynamic = "force-dynamic";

export default async function CardDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const card = withReadDatabase(({ query }) => query.getDetail(id));

  if (!card) {
    notFound();
  }

  return (
    <main className="page-shell">
      <nav className="top-nav">
        <Link href="/">首页</Link>
        <Link href="/cards">当前卡片</Link>
        <Link href="/history">历史归档</Link>
      </nav>
      <CardDetailView card={card} />
    </main>
  );
}
