import Link from "next/link";

import { Crest } from "./Crest";
import type { AnalyzedMatch } from "@/lib/types";

export function LiveCard({ match }: { match: AnalyzedMatch }) {
  const homeStats = match.home.stats;
  const awayStats = match.away.stats;
  const shots = (homeStats?.shots ?? 0) + (awayStats?.shots ?? 0);
  const onTarget = (homeStats?.shotsOnTarget ?? 0) + (awayStats?.shotsOnTarget ?? 0);
  const corners = (homeStats?.corners ?? 0) + (awayStats?.corners ?? 0);
  const lastEvent = match.events[match.events.length - 1];

  return (
    <Link className="live-card" href={`/mac/${match.id}`}>
      <div className="live-card-head">
        <span className="live-tag">
          <i aria-hidden="true" />
          Canlı · {match.minute ?? 0}&apos;
        </span>
        <span className="league-label">
          {match.league.flag} {match.league.shortName}
        </span>
      </div>

      <div className="live-scoreline">
        <span className="live-team">
          <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} size="lg" />
          <b>{match.home.shortName}</b>
        </span>
        <span className="live-score">
          {match.home.score}
          <span>:</span>
          {match.away.score}
        </span>
        <span className="live-team is-away">
          <b>{match.away.shortName}</b>
          <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} name={match.away.name} size="lg" />
        </span>
      </div>

      <div className="live-facts">
        <span>
          Şut <b>{shots}</b>
        </span>
        <span>
          İsabet <b>{onTarget}</b>
        </span>
        <span>
          Korner <b>{corners}</b>
        </span>
        <span>
          Kalan xG <b>{(match.live?.remainingXg ?? 0).toFixed(2)}</b>
        </span>
      </div>

      {lastEvent ? (
        <p className="event-line">
          <em>{lastEvent.clock}</em>
          {lastEvent.text.replace(/\s+at\s+\d+'?$/, "")}
        </p>
      ) : null}
    </Link>
  );
}
