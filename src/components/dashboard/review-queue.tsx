import Link from "next/link";
import type { ReviewQueueItem } from "@/infrastructure/db/dashboard-query";

export function ReviewQueue({ items }: { items: ReviewQueueItem[] }) {
  return (
    <section className="panel">
      <h2>待复核</h2>
      {items.length === 0 ? (
        <p className="empty-state">目前没有接近触发或已经触发的条件。</p>
      ) : (
        <ul className="plain-list dashboard-list">
          {items.map((item) => (
            <li key={item.conditionId}>
              <div className="timeline-heading">
                <strong>
                  {item.symbol} · {item.status}
                </strong>
                <Link href={`/cards/${item.cardId}`}>打开卡片</Link>
              </div>
              <p>{item.description}</p>
              {item.evidence ? <p className="muted">{item.evidence}</p> : null}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
