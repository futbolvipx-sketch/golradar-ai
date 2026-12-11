import type { RadarAxis } from "@/lib/model";

export interface RadarSeries {
  label: string;
  accent: string;
  values: number[];
}

interface RadarChartProps {
  axes: RadarAxis[];
  series: RadarSeries[];
  size?: number;
  showLabels?: boolean;
  caption?: string;
}

const RING_STEPS = [25, 50, 75, 100];

function point(cx: number, cy: number, radius: number, index: number, count: number): [number, number] {
  const angle = (Math.PI * 2 * index) / count - Math.PI / 2;
  return [cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius];
}

export function RadarChart({
  axes,
  series,
  size = 320,
  showLabels = true,
  caption,
}: RadarChartProps) {
  const count = axes.length;
  if (count < 3) return null;

  const padding = showLabels ? 46 : 12;
  const viewBox = size + padding * 2;
  const cx = viewBox / 2;
  const cy = viewBox / 2;
  const radius = size / 2;

  const ringPaths = RING_STEPS.map((step) => {
    const r = (radius * step) / 100;
    return Array.from({ length: count }, (_, i) => point(cx, cy, r, i, count))
      .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
      .join(" ") + " Z";
  });

  const spokes = Array.from({ length: count }, (_, i) => point(cx, cy, radius, i, count));
  const labels = Array.from({ length: count }, (_, i) => {
    const [x, y] = point(cx, cy, radius + 22, i, count);
    return { x, y, label: axes[i]?.label ?? "" };
  });

  return (
    <figure className="radar-figure">
      <svg
        className="radar-svg"
        viewBox={`0 0 ${viewBox} ${viewBox}`}
        role="img"
        aria-label={`Radar grafiği: ${series.map((s) => s.label).join(" ve ")}`}
      >
        <defs>
          {series.map((s, index) => (
            <radialGradient id={`radar-fill-${index}`} key={s.label} cx="50%" cy="50%" r="50%">
              <stop offset="0%" stopColor={s.accent} stopOpacity="0.33" />
              <stop offset="100%" stopColor={s.accent} stopOpacity="0.06" />
            </radialGradient>
          ))}
        </defs>

        <circle cx={cx} cy={cy} r={radius} className="radar-sweep-circle" />

        {ringPaths.map((d, i) => (
          <path key={d} d={d} className={`radar-ring ${i === RING_STEPS.length - 1 ? "radar-ring-outer" : ""}`} />
        ))}

        {spokes.map(([x, y]) => (
          <line key={`${x}-${y}`} x1={cx} y1={cy} x2={x} y2={y} className="radar-spoke" />
        ))}

        {series.map((s, seriesIndex) => {
          const points = axes.map((axe, i) => {
            const value = Math.max(0, Math.min(100, s.values[i] ?? 0));
            return point(cx, cy, (radius * value) / 100, i, count);
          });
          const path =
            points
              .map(([x, y], i) => `${i === 0 ? "M" : "L"}${x.toFixed(2)},${y.toFixed(2)}`)
              .join(" ") + " Z";

          return (
            <g key={s.label}>
              <path d={path} fill={`url(#radar-fill-${seriesIndex})`} stroke={s.accent} strokeWidth="1.8" strokeLinejoin="round" />
              {points.map(([x, y], i) => (
                <circle key={`${s.label}-${i}`} cx={x} cy={y} r="3" fill={s.accent} className="radar-dot" />
              ))}
            </g>
          );
        })}

        {showLabels
          ? labels.map(({ x, y, label }) => (
              <text
                key={label}
                x={x}
                y={y}
                className="radar-label"
                textAnchor={x > cx + 6 ? "start" : x < cx - 6 ? "end" : "middle"}
                dominantBaseline="middle"
              >
                {label}
              </text>
            ))
          : null}
      </svg>

      <figcaption className="radar-caption">
        <span className="radar-legend">
          {series.map((s) => (
            <span key={s.label} className="legend-item">
              <i style={{ background: s.accent }} aria-hidden="true" />
              {s.label}
            </span>
          ))}
        </span>
        {caption ? <span className="radar-note">{caption}</span> : null}
      </figcaption>
    </figure>
  );
}
