import Link from "next/link";

import type { MatchView } from "@/lib/types";
import { formatKickoff, num, pct, statusLabel, untilKickoff } from "@/lib/format";
import { formSequence } from "@/lib/model";
import { ConfidenceMeter, ProbBar } from "./ProbBar";

export function FormStrip({ form, accent }: { form: string; accent: string }) {
  const sequence = formSequence(form);
  return (
    <span className="form-strip" title={`Son ${sequence.length} maç: ${form}`}>
      {sequence.map((result, index) => (
        <i
          key={`${result}-${index}`}
          className={`form-dot form-${result}`}
          style={result === "G" ? { background: accent, color: "#04120a" } : undefined}
        >
          {result}
        </i>
      ))}
    </span>
  );
}

export function MatchCard({ match }: { match: MatchView }) {
  const { home, away, prediction, status } = match;
  const top = prediction.topScoreline;
  const relative = untilKickoff(match.kickoff);

  return (
    <article className={`match-card match-${status}`}>
      <div className="match-top">
        <div className="match-meta">
          <span className={`status-pill status-${status}`}>{statusLabel(status)}</span>
          <span className="match-league">
            {match.league} · {match.week}. hafta
          </span>
        </div>
        <span className="match-when">{formatKickoff(match.kickoff)}</span>
      </div>

      <div className="match-teams">
        <div className="team-line">
          <span className="team-accent" style={{ background: home.accent }} aria-hidden="true" />
          <span className="team-name">
            <b>{home.name}</b>
            <small>{home.shortName} · ev</small>
          </span>
          <FormStrip form={home.form} accent={home.accent} />
          {status !== "scheduled" ? <span className="team-score">{match.homeScore ?? "-"}</span> : null}
        </div>

        <div className="team-line">
          <span className="team-accent" style={{ background: away.accent }} aria-hidden="true" />
          <span className="team-name">
            <b>{away.name}</b>
            <small>{away.shortName} · deplasman</small>
          </span>
          <FormStrip form={away.form} accent={away.accent} />
          {status !== "scheduled" ? <span className="team-score">{match.awayScore ?? "-"}</span> : null}
        </div>
      </div>

      <ProbBar
        compact
        homeWin={prediction.homeWin}
        draw={prediction.draw}
        awayWin={prediction.awayWin}
        homeLabel="Ev"
        awayLabel="Dep."
      />

      <div className="match-stats">
        <div className="mini-stat">
          <span>xG</span>
          <b>
            {num(prediction.xgHome, 1)} – {num(prediction.xgAway, 1)}
          </b>
        </div>
        <div className="mini-stat">
          <span>Skor</span>
          <b>
            {top.home}-{top.away}
            <em> {pct(top.probability)}</em>
          </b>
        </div>
        <div className="mini-stat">
          <span>2.5 Üst</span>
          <b>{pct(prediction.over25)}</b>
        </div>
        <div className="mini-stat">
          <span>KG</span>
          <b>{pct(prediction.btts)}</b>
        </div>
      </div>

      <ConfidenceMeter value={prediction.confidence} />

      <div className="match-foot">
        <span className="verdict">
          Model önerisi <b>{prediction.verdict}</b>
          {relative ? <em> · {relative}</em> : null}
        </span>
        <Link className="detail-link" href={`/mac/${match.slug}`}>
          Radarı aç
          <svg viewBox="0 0 20 20" width="14" height="14" aria-hidden="true">
            <path d="M4 10h11M11 5l5 5-5 5" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </Link>
      </div>
    </article>
  );
}
