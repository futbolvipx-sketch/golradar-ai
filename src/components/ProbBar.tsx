interface ProbBarProps {
  homeWin: number;
  draw: number;
  awayWin: number;
  homeLabel: string;
  awayLabel: string;
  compact?: boolean;
}

const pct = (value: number): string => `${(value * 100).toFixed(0)}%`;

export function ProbBar({ homeWin, draw, awayWin, homeLabel, awayLabel, compact }: ProbBarProps) {
  const segments = [
    { key: "1", label: homeLabel, value: homeWin, tone: "home" },
    { key: "X", label: "Beraberlik", value: draw, tone: "draw" },
    { key: "2", label: awayLabel, value: awayWin, tone: "away" },
  ];

  const best = Math.max(homeWin, draw, awayWin);

  return (
    <div className={compact ? "probbar probbar-compact" : "probbar"}>
      <div className="probbar-track" role="img" aria-label={`1X2 olasılıkları: ${pct(homeWin)} / ${pct(draw)} / ${pct(awayWin)}`}>
        {segments.map((segment) => (
          <span
            key={segment.key}
            className={`probbar-seg probbar-${segment.tone} ${segment.value === best ? "is-top" : ""}`}
            style={{ width: `${Math.max(segment.value * 100, 2)}%` }}
          >
            {segment.value >= 0.12 ? pct(segment.value) : ""}
          </span>
        ))}
      </div>
      <div className="probbar-legend">
        {segments.map((segment) => (
          <span key={segment.key} className={`probbar-key probbar-${segment.tone}`}>
            <b>{segment.key}</b>
            <span>{segment.label}</span>
            <em>{pct(segment.value)}</em>
          </span>
        ))}
      </div>
    </div>
  );
}

interface ConfidenceMeterProps {
  value: number;
  label?: string;
}

export function ConfidenceMeter({ value, label = "Güven" }: ConfidenceMeterProps) {
  const tone = value >= 75 ? "high" : value >= 55 ? "mid" : "low";
  return (
    <div className={`conf conf-${tone}`}>
      <div className="conf-head">
        <span>{label}</span>
        <strong>{value}</strong>
      </div>
      <div className="conf-track">
        <div className="conf-fill" style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
