import React from "react";

export type RadarDatum = { label: string; value: number };

/** Radar de competências: mostra num relance onde o aluno está forte e fraco. */
export function SkillRadar({ data, size = 320 }: { data: RadarDatum[]; size?: number }) {
  const cx = size / 2;
  const cy = size / 2;
  const radius = size / 2 - 44;
  const count = data.length || 1;

  const point = (index: number, r: number): [number, number] => {
    const angle = -Math.PI / 2 + (index * 2 * Math.PI) / count;
    return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
  };

  const path = (mapRadius: (index: number) => number) =>
    data
      .map((_, i) => {
        const [x, y] = point(i, mapRadius(i));
        return `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`;
      })
      .join(" ") + " Z";

  const clamp = (value: number) => Math.max(0, Math.min(100, value));

  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} role="img" aria-label="Radar de competências">
      {[0.25, 0.5, 0.75, 1].map((ring) => (
        <path key={ring} d={path(() => radius * ring)} fill="none" stroke="rgba(255,255,255,.14)" strokeWidth={1} />
      ))}
      {data.map((item, i) => {
        const [ax, ay] = point(i, radius);
        const [lx, ly] = point(i, radius + 18);
        const anchor = lx < cx - 6 ? "end" : lx > cx + 6 ? "start" : "middle";
        return (
          <g key={item.label}>
            <line x1={cx} y1={cy} x2={ax} y2={ay} stroke="rgba(255,255,255,.12)" strokeWidth={1} />
            <text
              x={lx.toFixed(1)}
              y={ly.toFixed(1)}
              fill="rgba(255,255,255,.55)"
              fontSize={9.5}
              textAnchor={anchor}
              dominantBaseline="middle"
            >
              {item.label}
            </text>
          </g>
        );
      })}
      <path
        d={path((i) => (radius * clamp(data[i]?.value ?? 0)) / 100)}
        fill="rgba(145,132,217,.2)"
        stroke="#9184d9"
        strokeWidth={2}
        strokeLinejoin="round"
      />
      {data.map((item, i) => {
        const [x, y] = point(i, (radius * clamp(item.value)) / 100);
        return <circle key={item.label} cx={x.toFixed(1)} cy={y.toFixed(1)} r={2.8} fill="#5d5294" />;
      })}
    </svg>
  );
}
