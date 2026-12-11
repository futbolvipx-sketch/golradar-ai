import Link from "next/link";

import { formatKickoffShort } from "@/lib/format";
import type { AnalyzedMatch } from "@/lib/types";

interface PickRowProps {
  match: AnalyzedMatch;
  rank: number;
}

export function PickRow({ match, rank }: PickRowProps) {
  const probability = Math.round(match.pick.probability * 100);
  const sub =
    match.state === "pre"
      ? `${match.pick.label} · ${formatKickoffShort(match.kickoff)} · ${match.league.country} ${match.league.shortName}`
      : `${match.pick.label} · ${match.minute ?? 90}' · ${match.league.country} ${match.league.shortName}`;

  return (
    <Link className="pick-row" href={`/mac/${match.id}`}>
      <span className="rank-badge">{rank}</span>
      <span className="pick-main">
        <span className="pick-title">
          {match.home.shortName} - {match.away.shortName}
        </span>
        <span className="pick-sub">{sub}</span>
      </span>
      <span className="pick-right">
        <span className="pick-prob">{probability}%</span>
        <span className="pick-conf">Güven {match.prediction.confidence}</span>
      </span>
    </Link>
  );
}
