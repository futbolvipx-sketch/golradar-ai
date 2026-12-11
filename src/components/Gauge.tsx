interface GaugeProps {
  value: number;
  size?: number;
  stroke?: number;
}

/** Dairesel güven göstergesi (saf SVG) */
export function Gauge({ value, size = 46, stroke = 4 }: GaugeProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - stroke) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = (clamped / 100) * circumference;
  const tone = clamped >= 72 ? "hot" : clamped >= 55 ? "warm" : "calm";
  const color = tone === "hot" ? "var(--green)" : tone === "warm" ? "var(--amber)" : "var(--muted)";

  return (
    <div className={`gauge is-${tone}`} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="rgba(144,179,161,0.18)"
          strokeWidth={stroke}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={`${filled} ${circumference}`}
        />
      </svg>
      <span className="gauge-value" style={{ fontSize: size <= 40 ? "0.7rem" : "0.84rem" }}>
        {clamped}
      </span>
    </div>
  );
}
