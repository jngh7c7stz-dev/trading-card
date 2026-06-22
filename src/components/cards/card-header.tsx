import Link from "next/link";
import type { CardDetail } from "@/infrastructure/db/card-query";

export function CardHeader({ card }: { card: CardDetail }) {
  const statusLabel =
    card.card.status === "ARCHIVED" ? "已清仓归档" : "持仓中";

  return (
    <header className="card-header">
      <div>
        <p className="eyebrow">{card.security.market} / {tradeTypeLabel(card.card.tradeType)}</p>
        <h1>
          {card.security.symbol} {card.security.name}
        </h1>
        <p className="summary">
          建仓日 {card.card.openedTradeDate}
          {card.card.closedTradeDate ? `，清仓日 ${card.card.closedTradeDate}` : ""}
        </p>
      </div>
      <span className="status">{statusLabel}</span>
      <nav className="link-row" aria-label="关联卡片">
        {card.previousCard ? (
          <Link href={`/cards/${card.previousCard.id}`}>
            上一轮交易 {card.previousCard.symbol}
          </Link>
        ) : null}
        {card.nextCard ? (
          <Link href={`/cards/${card.nextCard.id}`}>
            下一轮交易 {card.nextCard.symbol}
          </Link>
        ) : null}
        <Link href={`/cards/${card.card.id}/edit`}>继续更新</Link>
      </nav>
    </header>
  );
}

function tradeTypeLabel(value: CardDetail["card"]["tradeType"]): string {
  switch (value) {
    case "FUNDAMENTAL":
      return "基本面持有";
    case "TREND":
      return "趋势交易";
    case "EVENT":
      return "事件交易";
  }
}
