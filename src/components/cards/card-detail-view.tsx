import type { CardDetail } from "@/infrastructure/db/card-query";
import { CardHeader } from "./card-header";
import { CardTimeline } from "./card-timeline";
import { CurrentLogic } from "./current-logic";
import { LogicHistory } from "./logic-history";

const conditionLabels = {
  INVALIDATION: "逻辑失效条件",
  REDUCE: "允许减仓条件",
  EXIT: "允许清仓条件",
  REENTRY: "重新买入条件",
} as const;

export function CardDetailView({ card }: { card: CardDetail }) {
  return (
    <>
      <section className="panel">
        <CardHeader card={card} />
      </section>
      <CurrentLogic logic={card.latestLogic} />
      <section className="panel">
        <h2>持仓与盈亏</h2>
        <dl className="mini-stats">
          <div>
            <dt>汇总数量</dt>
            <dd>{card.aggregatePosition.quantity}</dd>
          </div>
          <div>
            <dt>平均成本</dt>
            <dd>{card.aggregatePosition.averageCost}</dd>
          </div>
          <div>
            <dt>已实现盈亏</dt>
            <dd>{card.aggregatePosition.realizedPnl}</dd>
          </div>
        </dl>
        {card.accountPositions.length > 0 ? (
          <ul className="plain-list">
            {card.accountPositions.map((account) => (
              <li key={account.accountId}>
                {account.accountName} / {account.broker}: 数量{" "}
                {account.position.quantity}，已实现盈亏{" "}
                {account.position.realizedPnl}
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty-state">暂无交易记录。</p>
        )}
      </section>
      <section className="panel">
        <h2>条件清单</h2>
        <div className="condition-grid">
          {Object.entries(card.conditionsByCategory).map(
            ([category, conditions]) => (
              <section key={category}>
                <h3>{conditionLabels[category as keyof typeof conditionLabels]}</h3>
                {conditions.length === 0 ? (
                  <p className="empty-state">暂无条件。</p>
                ) : (
                  <ul className="plain-list">
                    {conditions.map((condition) => (
                      <li key={condition.id}>
                        <strong>{condition.status}</strong> {condition.description}
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            ),
          )}
        </div>
      </section>
      <LogicHistory versions={card.logicVersions} />
      <CardTimeline events={card.events} />
    </>
  );
}
