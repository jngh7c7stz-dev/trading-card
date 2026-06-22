import type { NetWorthPoint } from "@/application/snapshots/record-snapshot";

export function NetWorthChart({ points }: { points: NetWorthPoint[] }) {
  if (points.length === 0) {
    return (
      <section className="panel">
        <h2>总盈亏日期表</h2>
        <p className="empty-state">还没有可用的 CNY 快照点；不会自动补日期。</p>
      </section>
    );
  }

  const width = 640;
  const height = 180;
  const values = points.map((point) => Number(point.value));
  const min = Math.min(...values);
  const max = Math.max(...values);
  const range = max - min || 1;
  const coordinates = points.map((point, index) => {
    const x =
      points.length === 1 ? width / 2 : (index / (points.length - 1)) * width;
    const y = height - ((Number(point.value) - min) / range) * height;
    return { ...point, x, y };
  });
  const path = coordinates
    .map((point, index) => `${index === 0 ? "M" : "L"} ${point.x} ${point.y}`)
    .join(" ");

  return (
    <section className="panel">
      <h2>总盈亏日期表</h2>
      <svg
        className="net-worth-chart"
        role="img"
        aria-label="按快照日期展示的账户净值曲线"
        viewBox={`0 0 ${width} ${height}`}
      >
        <path d={path} fill="none" stroke="currentColor" strokeWidth="3" />
        {coordinates.map((point) => (
          <circle
            key={`${point.date}-${point.value}`}
            cx={point.x}
            cy={point.y}
            r="4"
          >
            <title>
              {point.date}: {point.value}
            </title>
          </circle>
        ))}
      </svg>
      <ol className="plain-list">
        {points.map((point) => (
          <li key={`${point.date}-${point.value}`}>
            {point.date} · {point.value}
          </li>
        ))}
      </ol>
    </section>
  );
}
