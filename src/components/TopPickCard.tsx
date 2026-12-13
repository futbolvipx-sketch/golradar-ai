import Link from "next/link";

import { Crest } from "./Crest";
import { Gauge } from "./Gauge";
import { formatKickoffShort, num } from "@/lib/format";
import type { AnalyzedMatch, MatchState } from "@/lib/types";

interface TopPickCardProps {
  match: AnalyzedMatch;
  rank: number;
  /** gol: 1.5 / 2.5 üst analizi · korner: korner üst analizi */
  mode: "gol" | "korner";
  /** gol modunda hangi hat öne çıkarılıyor (yalnız 2.5) */
  line?: 2.5;
  /** korner modunda hangi hat öne çıkarılıyor */
  cornerLine?: 7.5 | 8.5 | 9.5;
  /** Maçın güncel durumu (kilitli liste) */
  status?: { state: MatchState; score: string; minute: number | null } | null;
}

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

export function TopPickCard({
  match,
  rank,
  mode,
  line,
  cornerLine,
  status,
}: TopPickCardProps) {
  const isGoal = mode === "gol";

  const goalLines = [{ label: "2.5 Üst", value: match.goalProb.over25 }];
  const fallbackGoal = [...goalLines].sort((a, b) => b.value - a.value)[0] ?? null;
  const requested = line ? goalLines.find((item) => item.label === `${line} Üst`) : null;
  const goalBest = requested
    ? requested
    : match.goalRec
      ? { label: match.goalRec.label, value: match.goalRec.probability }
      : { label: fallbackGoal?.label ?? "—", value: fallbackGoal?.value ?? 0 };

  const cornerLines = (match.cornerLines ?? []).filter((item) => [7.5, 8.5, 9.5].includes(item.line));
  const corner = cornerLine
    ? (match.cornerLines.find((item) => item.line === cornerLine) ?? match.cornerPick)
    : match.cornerPick;

  const homeFor = match.teamStats?.home ? match.teamStats.home.cornersWon / match.teamStats.home.played : null;
  const awayAgainst = match.teamStats?.away ? match.teamStats.away.cornersLost / match.teamStats.away.played : null;

  const score = isGoal ? match.goalScore : match.cornerScore;
  const scoreLabel = isGoal ? "Gol güveni" : "Korner güveni";

  return (
    <article className={`pick-card ${isGoal ? "is-gol" : "is-korner"}`}>
      <header className="pc-head">
        <span className="pc-rank">{rank}</span>
        <span className="pc-league">
          {match.league.flag} {match.league.shortName}
          <em>{formatKickoffShort(match.kickoff)}</em>
          {isGoal && line ? <em className="pc-line-tag">{line} ÜST</em> : null}
          {!isGoal && cornerLine ? <em className="pc-line-tag">{cornerLine} KORNER</em> : null}
          {status && status.state === "post" ? (
            <em className="pc-state">Bitti {status.score}</em>
          ) : status && status.state === "in" ? (
            <em className="pc-state is-live">Başladı</em>
          ) : null}
        </span>
        <span className="pc-rel">
          <Gauge value={score} size={50} />
          <span>{scoreLabel}</span>
        </span>
      </header>

      <div className="pc-teams">
        <div className="pc-team">
          <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} size="lg" />
          <b>{match.home.shortName}</b>
          <small>{isGoal ? `xG ${num(match.prediction.xgHome, 2)}` : homeFor !== null ? `${num(homeFor, 1)} korner` : "—"}</small>
        </div>
        <span className="pc-vs">vs</span>
        <div className="pc-team is-away">
          <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} name={match.away.name} size="lg" />
          <b>{match.away.shortName}</b>
          <small>{isGoal ? `xG ${num(match.prediction.xgAway, 2)}` : awayAgainst !== null ? `${num(awayAgainst, 1)} korner yiyor` : "—"}</small>
        </div>
      </div>

      {isGoal ? (
        <div className="rec-block gol">
          <div className="rec-line">
            <span>{line ? `${line} üst olasılığı` : "Gol önerisi"}</span>
            <b>{goalBest.label}</b>
            <em>{Math.round(goalBest.value * 100)}%</em>
          </div>
          <div className="bar-list">
            {goalLines.map((line) => (
              <Bar key={line.label} label={line.label} value={line.value} best={line.label === goalBest.label} />
            ))}
          </div>
          <p className="rec-note">
            Toplam xG <b>{num(match.prediction.xgHome + match.prediction.xgAway, 2)}</b> · en olası skor{" "}
            {match.prediction.topScoreline.home}-{match.prediction.topScoreline.away}
            {match.odds ? ` · piyasa 2.5 üst %${Math.round(match.odds.over * 100)}` : ""}
            {match.marketEdge !== null
              ? ` · model ${match.marketEdge >= 0 ? "+" : ""}${match.marketEdge} puan`
              : ""}
          </p>
        </div>
      ) : (
        <div className="rec-block korner">
          <div className="rec-line">
            <span>Korner önerisi</span>
            <b>{corner?.label ?? "—"}</b>
            <em>{Math.round((corner?.probability ?? 0) * 100)}%</em>
          </div>
          <div className="bar-list">
            {cornerLines.map((line) => (
              <Bar key={line.line} label={`${line.line} üst`} value={line.probability} best={line.line === corner?.line} />
            ))}
          </div>
          <p className="rec-note">
            Beklenen korner <b>{num(match.cornerEstimate, 1)}</b>
            {homeFor !== null ? ` · ${match.home.shortName} ${num(homeFor, 1)} kazanıyor` : ""}
            {awayAgainst !== null ? ` · ${match.away.shortName} ${num(awayAgainst, 1)} veriyor` : ""}
          </p>
        </div>
      )}

      <footer className="pc-foot">
        <Link className="pc-link" href={`/mac/${match.id}`}>
          Detaylı analiz
        </Link>
        <span className="pc-conf">
          {isGoal
            ? `Model güveni ${match.prediction.confidence} · korner ${corner ? Math.round(corner.probability * 100) : "—"}%`
            : `Model güveni ${match.prediction.confidence} · 2.5 üst ${Math.round(match.goalProb.over25 * 100)}%`}
        </span>
      </footer>
    </article>
  );
}
