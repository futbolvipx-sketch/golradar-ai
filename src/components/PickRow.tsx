import Link from "next/link";

import { formatKickoffShort } from "@/lib/format";
import type { AnalyzedMatch } from "@/lib/types";

interface PickRowProps {
  match: AnalyzedMatch;
  rank: number;
  /** Varsayılan olarak match.pick gösterilir; gol sinyali gibi farklı bir öneri için geçersiz kılınır */
  label?: string;
  probability?: number;
  note?: string;
}

export function PickRow({ match, rank, label, probability, note }: PickRowProps) {
  const value = Math.round((probability ?? match.pick.probability) * 100);
  const pickLabel = label ?? match.pick.label;
  const sub = note
    ? note
    : match.state === "pre"
      ? `${pickLabel} · ${formatKickoffShort(match.kickoff)} · ${match.league.flag} ${match.league.shortName}`
      : `${pickLabel} · ${match.minute ?? 90}' · ${match.league.flag} ${match.league.shortName}`;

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
        <span className="pick-prob">{value}%</span>
        <span className="pick-conf">{pickLabel}</span>
      </span>
    </Link>
  );
}
