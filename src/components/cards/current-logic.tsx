import type { LogicVersion } from "@/domain/card";

export function CurrentLogic({ logic }: { logic: LogicVersion | null }) {
  if (!logic) {
    return (
      <section className="panel">
        <h2>当前逻辑</h2>
        <p className="empty-state">还没有确认过核心逻辑。</p>
      </section>
    );
  }

  return (
    <section className="panel">
      <h2>当前逻辑</h2>
      <p>{logic.coreThesis}</p>
      <dl className="definition-grid">
        <div>
          <dt>市场已预期</dt>
          <dd>{logic.pricedIn}</dd>
        </div>
        <div>
          <dt>未来超预期</dt>
          <dd>{logic.potentialSurprise}</dd>
        </div>
        <div>
          <dt>确认时间</dt>
          <dd>{logic.confirmedAt ?? "未记录"}</dd>
        </div>
      </dl>
    </section>
  );
}
