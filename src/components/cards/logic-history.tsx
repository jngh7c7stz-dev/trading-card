import type { LogicVersion } from "@/domain/card";

export function LogicHistory({ versions }: { versions: LogicVersion[] }) {
  return (
    <section className="panel">
      <h2>逻辑版本历史</h2>
      {versions.length === 0 ? (
        <p className="empty-state">暂无逻辑版本。</p>
      ) : (
        <ol className="timeline-list">
          {[...versions].reverse().map((version) => (
            <li key={version.id} data-testid="logic-version">
              <div className="timeline-heading">
                <strong>版本 {version.version}</strong>
                <time>{dateOnly(version.effectiveAt)}</time>
              </div>
              <p>{version.coreThesis}</p>
              <p className="muted">{version.changeReason}</p>
            </li>
          ))}
        </ol>
      )}
    </section>
  );
}

function dateOnly(value: string): string {
  return value.slice(0, 10);
}
