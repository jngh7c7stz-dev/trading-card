import type { CardEvent } from "@/domain/card";

export function CardTimeline({ events }: { events: CardEvent[] }) {
  return (
    <section className="panel">
      <h2>时间线</h2>
      {events.length === 0 ? (
        <p className="empty-state">暂无事件。</p>
      ) : (
        <ol className="timeline-list">
          {events.map((event) => (
            <li key={event.id}>
              <div className="timeline-heading">
                <strong>{eventLabel(event.kind)}</strong>
                <time>{event.occurredAt}</time>
              </div>
              <p>{event.summary}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function eventLabel(kind: string): string {
  switch (kind) {
    case "CARD_CREATED":
      return "建仓";
    case "CARD_ARCHIVED":
      return "清仓";
    case "LOGIC_REVISED":
      return "逻辑修订";
    case "TRADE_BUY":
      return "买入";
    case "TRADE_SELL":
      return "卖出";
    case "CONDITION_CREATED":
      return "条件创建";
    case "CONDITION_STATUS_CONFIRMED":
      return "条件确认";
    case "CONDITION_SUGGESTION_REJECTED":
      return "建议驳回";
    default:
      return kind;
  }
}
