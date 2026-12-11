import Link from "next/link";

import { Crest } from "./Crest";
import { Gauge } from "./Gauge";
import { formatKickoffShort, num, pct } from "@/lib/format";
import type { AnalyzedMatch } from "@/lib/types";

interface TopPickCardProps {
  match: AnalyzedMatch;
  rank: number;
}

/** Yüzde çubuğu satırı */
function Bar({ label, value, best }: { label: string; value: number; best: boolean }) {
  return (
    <div className={`bar-row ${best ? "is-best" : ""}`}>
      <span className="bar-label">{label}</span>
      <span className="bar-track">
        <i style={{ width: `${Math.min(100, Math.max(2, value * 100))}%` }} />
      </span>
      <span className="bar-value">{Math.round(value * 100)}%</span>
    </div>
  );
}

export function TopPickCard({ match, rank }: TopPickCardProps) {
  const goalLines = [1.5, 2.5, 3.5].map((line) => ({
    line,
    label: `${line} Üst`,
    value: match.markets.find((market) => market.label === `${line} Üst`)?.probability ?? 0,
  }));
  const fallbackGoal = [...goalLines].sort((a, b) => b.value - a.value)[0] ?? null;
  const goal = match.goalRec
    ? { label: match.goalRec.label, probability: match.goalRec.probability }
    : fallbackGoal
      ? { label: fallbackGoal.label, probability: fallbackGoal.value }
      : null;
  const corner = match.cornerPick;
  const cornerLines = (match.cornerLines ?? []).filter((line) => [7.5, 8.5, 9.5, 10.5].includes(line.line));

  const homeCorners = match.teamStats?.home
    ? match.teamStats.home.cornersWon / match.teamStats.home.played
    : null;
  const awayConceded = match.teamStats?.away
    ? match.teamStats.away.cornersLost / match.teamStats.away.played
    : null;

  const tabId = match.id;

  return (
    <article className="pick-card">
      <header className="pc-head">
        <span className="pc-rank">{rank}</span>
        <span className="pc-league">
          {match.league.flag} {match.league.shortName}
          <em>{formatKickoffShort(match.kickoff)}</em>
        </span>
        <span className="pc-rel">
          <Gauge value={match.reliability} size={48} />
          <span>Güven</span>
        </span>
      </header>

      <div className="pc-teams">
        <div className="pc-team">
          <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} size="lg" />
          <b>{match.home.shortName}</b>
          <small>xG {num(match.prediction.xgHome, 2)}</small>
        </div>
        <span className="pc-vs">vs</span>
        <div className="pc-team is-away">
          <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} name={match.away.name} size="lg" />
          <b>{match.away.shortName}</b>
          <small>xG {num(match.prediction.xgAway, 2)}</small>
        </div>
      </div>

      <div className="tabs">
        <input className="tab-in" type="radio" id={`gol-${tabId}`} name={`tab-${tabId}`} defaultChecked />
        <input className="tab-in" type="radio" id={`korner-${tabId}`} name={`tab-${tabId}`} />

        <div className="tab-bar">
          <label htmlFor={`gol-${tabId}`}>⚽ Gol önerisi</label>
          <label htmlFor={`korner-${tabId}`}>🚩 Korner önerisi</label>
        </div>

        <div className="tab-pane pane-gol">
          {goal ? (
            <>
              <div className="rec-line">
                <span>Öneri</span>
                <b>{goal.label}</b>
                <em>{Math.round(goal.probability * 100)}%</em>
              </div>
              <div className="bar-list">
                {goalLines.map((line) => (
                  <Bar key={line.line} label={line.label} value={line.value} best={line.label === goal.label} />
                ))}
              </div>
              <p className="rec-note">
                En olası skor {match.prediction.topScoreline.home}-{match.prediction.topScoreline.away} ·
                model güveni {match.prediction.confidence}/100
                {match.odds ? ` · piyasa 2.5 üst %${Math.round(match.odds.over * 100)}` : ""}
                {match.marketEdge !== null ? ` · model piyasadan ${match.marketEdge > 0 ? "+" : ""}${match.marketEdge} puan` : ""}
              </p>
            </>
          ) : (
            <p className="rec-note">Gol önerisi üretilemedi.</p>
          )}
        </div>

        <div className="tab-pane pane-korner">
          {corner ? (
            <>
              <div className="rec-line is-corner">
                <span>Öneri</span>
                <b>{corner.label}</b>
                <em>{Math.round(corner.probability * 100)}%</em>
              </div>
              <div className="bar-list">
                {cornerLines.map((line) => (
                  <Bar key={line.line} label={`${line.line} üst`} value={line.probability} best={line.line === corner.line} />
                ))}
              </div>
              <p className="rec-note">
                Beklenen korner {num(match.cornerEstimate, 1)}
                {homeCorners !== null ? ` · ${match.home.shortName} maç başına ${num(homeCorners, 1)} korner kazanıyor` : ""}
                {awayConceded !== null ? ` · ${match.away.shortName} ${num(awayConceded, 1)} korner veriyor` : ""}
              </p>
            </>
          ) : (
            <p className="rec-note">Korner verisi yok.</p>
          )}
        </div>
      </div>

      <footer className="pc-foot">
        <Link className="pc-link" href={`/mac/${match.id}`}>
          Detaylı analiz
        </Link>
        <span className="pc-conf">
          Model güveni {match.prediction.confidence} · 2.5 üst {pct(match.prediction.over25)}
        </span>
      </footer>
    </article>
  );
}
