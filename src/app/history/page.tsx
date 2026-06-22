import Link from "next/link";
import { CardList } from "@/components/cards/card-list";
import { withReadDatabase } from "@/app/read-db";

export const dynamic = "force-dynamic";

export default async function HistoryPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const cards = withReadDatabase(({ query }) => query.listCards("ARCHIVED"));
  const filtered = cards.filter((card) => {
    const market = single(params.market);
    const tradeType = single(params.tradeType);
    const openedFrom = single(params.openedFrom);
    const closedTo = single(params.closedTo);
    const resultSign = single(params.resultSign);

    if (market && card.market !== market) {
      return false;
    }
    if (tradeType && card.tradeType !== tradeType) {
      return false;
    }
    if (openedFrom && card.openedTradeDate < openedFrom) {
      return false;
    }
    if (closedTo && (card.closedTradeDate ?? "") > closedTo) {
      return false;
    }
    if (resultSign === "positive" && Number(card.realizedPnl) <= 0) {
      return false;
    }
    if (resultSign === "negative" && Number(card.realizedPnl) >= 0) {
      return false;
    }

    return true;
  });

  return (
    <main className="page-shell">
      <nav className="top-nav">
        <Link href="/">首页</Link>
        <Link href="/cards">当前卡片</Link>
      </nav>
      <section className="panel">
        <p className="eyebrow">历史在册</p>
        <h1>历史归档</h1>
        <p className="summary">
          清仓后的卡片会永久保留在这里，关闭持仓状态不等于删除记录。
        </p>
        <CardList cards={filtered} emptyText="暂无归档卡片。" />
      </section>
    </main>
  );
}

function single(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}
