import Link from "next/link";

import { Crest } from "./Crest";
import { Gauge } from "./Gauge";
import type { AnalyzedMatch } from "@/lib/types";

function statusText(match: AnalyzedMatch): { minute: string | null; text: string } {
  if (match.state === "in") {
    return { minute: `${match.minute ?? 0}'`, text: match.signal.detail.replace(/^\d+'(\s·\s)?/, "") };
  }
  if (match.state === "post") {
    return { minute: null, text: "Maç sonu · model değerlendirmesi" };
  }
  return { minute: null, text: match.signal.detail };
}

export function SignalRow({ match }: { match: AnalyzedMatch }) {
  const status = statusText(match);
  const hasScore = match.state !== "pre";

  return (
    <Link className="signal-row" href={`/mac/${match.id}`}>
      <Gauge value={match.signal.score} />

      <span className="signal-main">
        <span className="signal-teams">
          <span className="team-pair">
            <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} />
            <span className="team-name">{match.home.shortName}</span>
          </span>
          <span className={`score-pill ${hasScore ? "" : "is-pre"}`}>
            {hasScore ? `${match.home.score} - ${match.away.score}` : "vs"}
          </span>
          <span className="team-pair">
            <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} name={match.away.name} />
            <span className="team-name">{match.away.shortName}</span>
          </span>
        </span>
        <span className="signal-detail">
          {status.minute ? (
            <>
              <span className="minute">{status.minute}</span>
              <span className="dot-sep"> · </span>
            </>
          ) : null}
          {status.text}
        </span>
      </span>

      <span className="chevron" aria-hidden="true">
        <svg viewBox="0 0 20 20" width="16" height="16">
          <path
            d="M7 5l5 5-5 5"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </Link>
  );
}
