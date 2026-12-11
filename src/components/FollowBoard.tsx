"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "golradar-follows";

export interface FollowMatch {
  id: string;
  homeId: string;
  awayId: string;
  homeName: string;
  awayName: string;
  pickLabel: string;
  probability: number;
  confidence: number;
  time: string;
  league: string;
  state: "pre" | "in" | "post";
  score: string;
}

export interface FollowTeam {
  id: string;
  name: string;
  abbreviation: string;
  league: string;
}

interface FollowBoardProps {
  matches: FollowMatch[];
  teams: FollowTeam[];
}

export function FollowBoard({ matches, teams }: FollowBoardProps) {
  const [followed, setFollowed] = useState<string[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setFollowed(parsed.filter((id): id is string => typeof id === "string"));
    } catch {
      setFollowed([]);
    }
    setReady(true);
  }, []);

  const toggle = (id: string) => {
    setFollowed((previous) => {
      const next = previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id];
      try {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      } catch {
        /* kota dolu vs. — sessizce geç */
      }
      return next;
    });
  };

  const followedSet = useMemo(() => new Set(followed), [followed]);
  const watched = matches.filter((m) => followedSet.has(m.homeId) || followedSet.has(m.awayId));

  if (!ready) {
    return (
      <div className="empty">
        <h3>Takip listen yükleniyor…</h3>
      </div>
    );
  }

  return (
    <div>
      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Takip ettiğin maçlar</h2>
          <span className="pick-conf">{watched.length} maç</span>
        </div>

        {watched.length === 0 ? (
          <div className="empty">
            <h3>Henüz takım takip etmiyorsun</h3>
            <p>Aşağıdan takım seç; günün maçlarında o takımlar en üstte görünsün.</p>
          </div>
        ) : (
          <div className="stack">
            {watched.map((match) => (
              <Link className="pick-row" key={match.id} href={`/mac/${match.id}`}>
                <span className="rank-badge" style={{ fontSize: "0.66rem" }}>
                  {match.state === "in" ? "CANLI" : match.state === "post" ? "BİTTİ" : "TAKİP"}
                </span>
                <span className="pick-main">
                  <span className="pick-title">
                    {match.homeName} - {match.awayName}
                  </span>
                  <span className="pick-sub">
                    {match.pickLabel} · {match.time} · {match.league}
                  </span>
                </span>
                <span className="pick-right">
                  <span className="pick-prob">{Math.round(match.probability * 100)}%</span>
                  <span className="pick-conf">Güven {match.confidence}</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </section>

      <section className="section">
        <div className="section-head">
          <h2 className="section-title">Takım ekle</h2>
          <span className="pick-conf">{followed.length} takip</span>
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 7 }}>
          {teams.map((team) => {
            const on = followedSet.has(team.id);
            return (
              <button
                key={team.id}
                type="button"
                className={`follow-btn ${on ? "is-on" : ""}`}
                onClick={() => toggle(team.id)}
                aria-pressed={on}
              >
                {on ? "★" : "☆"} {team.name}
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}
