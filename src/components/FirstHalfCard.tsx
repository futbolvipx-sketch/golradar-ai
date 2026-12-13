import { Crest } from "./Crest";
import { formatKickoffShort } from "@/lib/format";
import type { AnalyzedMatch, MatchState } from "@/lib/types";

interface FirstHalfCardProps {
  match: AnalyzedMatch;
  rank: number;
  probability: number;
  lambda: number;
  reasons?: string[];
  /** Kaç gerekçe gösterilecek (ana sayfada kısa, tam sayfada hepsi) */
  maxReasons?: number;
  status?: { state: MatchState; score: string; minute: number | null } | null;
}

export function FirstHalfCard({
  match,
  rank,
  probability,
  lambda,
  reasons = [],
  maxReasons = 3,
  status,
}: FirstHalfCardProps) {
  const value = Math.round(probability * 100);
  const hot = probability >= 0.75;

  return (
    <article className={`fh-card ${hot ? "is-hot" : "is-warm"}`}>
      <header className="fh-head">
        <span className="pc-rank">{rank}</span>
        <span className="fh-teams">
          <span className="fh-title">
            <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} />
            {match.home.shortName} - {match.away.shortName}
          </span>
          <span className="fh-sub">
            {formatKickoffShort(match.kickoff)} · {match.league.flag} {match.league.shortName}
            {status && status.state === "post" ? ` · bitti ${status.score}` : ""}
            {status && status.state === "in" ? " · başladı" : ""}
          </span>
        </span>
        <span className="fh-pct">
          <b>{value}%</b>
          <em>İY 0.5 üst</em>
        </span>
      </header>

      <div className="fh-track" aria-hidden="true">
        <i style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
      </div>

      <p className="fh-lambda">
        İlk yarı gol beklentisi <b>{lambda.toFixed(2)}</b> · maç geneli 2.5 üst %
        {Math.round(match.goalProb.over25 * 100)}
      </p>

      {reasons.length > 0 ? (
        <ul className="fh-reasons">
          {reasons.slice(0, maxReasons).map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
      ) : null}
    </article>
  );
}
