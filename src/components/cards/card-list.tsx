import Link from "next/link";
import type { CardSummary } from "@/infrastructure/db/card-query";

export function CardList({
  cards,
  emptyText,
}: {
  cards: CardSummary[];
  emptyText: string;
}) {
  if (cards.length === 0) {
    return <p className="empty-state">{emptyText}</p>;
  }

  return (
    <div className="card-list">
      {cards.map((card) => (
        <article className="list-card" key={card.id}>
          <div>
            <p className="eyebrow">
              {card.market} / {statusLabel(card.status)}
            </p>
            <h2>
              <Link href={`/cards/${card.id}`}>
                {card.symbol} {card.name}
              </Link>
            </h2>
            <p className="summary">{card.latestThesis ?? "暂无逻辑摘要"}</p>
          </div>
          <dl className="mini-stats">
            <div>
              <dt>数量</dt>
              <dd>{card.quantity}</dd>
            </div>
            <div>
              <dt>已实现盈亏</dt>
              <dd>{card.realizedPnl}</dd>
            </div>
            <div>
              <dt>建仓日</dt>
              <dd>{card.openedTradeDate}</dd>
            </div>
            {card.closedTradeDate ? (
              <div>
                <dt>清仓日</dt>
                <dd>{card.closedTradeDate}</dd>
              </div>
            ) : null}
          </dl>
        </article>
      ))}
    </div>
  );
}

function statusLabel(status: CardSummary["status"]): string {
  return status === "ARCHIVED" ? "已归档" : "持仓中";
}
