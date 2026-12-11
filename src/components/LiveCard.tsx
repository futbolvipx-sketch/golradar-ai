import Link from "next/link";

import { Crest } from "./Crest";
import { Gauge } from "./Gauge";
import type { AnalyzedMatch } from "@/lib/types";

export function LiveCard({ match }: { match: AnalyzedMatch }) {
  const over25 = match.live?.lines.find((line) => line.line === 2.5)?.probability ?? match.prediction.over25;
  const over35 = match.live?.lines.find((line) => line.line === 3.5)?.probability ?? match.prediction.over35;
  const nextGoal = match.live?.nextGoal ?? 0.5;
  const leaderProb = match.live
    ? Math.max(match.live.homeWin, match.live.draw, match.live.awayWin)
    : Math.max(match.prediction.homeWin, match.prediction.draw, match.prediction.awayWin);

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

      <div className="market-grid">
        <div className="market-box">
          <span>Sinyal gücü</span>
          <b>
            {match.signal.score}
            <em>/100</em>
          </b>
        </div>
        <div className="market-box">
          <span>Öne çıkan</span>
          <b>
            {match.pick.label.length > 12 ? `${match.pick.label.slice(0, 11)}…` : match.pick.label}
            <em>{Math.round(match.pick.probability * 100)}%</em>
          </b>
        </div>
        <div className="market-box">
          <span>2.5 Üst</span>
          <b>
            {Math.round(over25 * 100)}%
            <em>3.5 {Math.round(over35 * 100)}%</em>
          </b>
        </div>
        <div className="market-box">
          <span>Sonraki gol</span>
          <b>
            {Math.round(nextGoal * 100)}%
            <em>MS {Math.round(leaderProb * 100)}%</em>
          </b>
        </div>
      </div>

      <div className="live-stats">
        <span>
          Şut <b>{shots}</b> ({onTarget} isabet)
        </span>
        <span>
          Korner <b>{corners}</b>
        </span>
        <span>
          Kalan xG <b>{(match.live?.remainingXg ?? 0).toFixed(2)}</b>
        </span>
        <span style={{ marginLeft: "auto" }}>
          <Gauge value={match.signal.score} size={30} stroke={3} />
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
