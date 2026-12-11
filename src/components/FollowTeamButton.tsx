"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "golradar-follows";

export function FollowTeamButton({ teamId, name }: { teamId: string; name: string }) {
  const [on, setOn] = useState(false);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      if (Array.isArray(parsed)) setOn(parsed.includes(teamId));
    } catch {
      setOn(false);
    }
    setReady(true);
  }, [teamId]);

  const toggle = () => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      const parsed: unknown = raw ? JSON.parse(raw) : [];
      const list: string[] = Array.isArray(parsed)
        ? parsed.filter((id): id is string => typeof id === "string")
        : [];
      const next = list.includes(teamId) ? list.filter((id) => id !== teamId) : [...list, teamId];
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setOn(next.includes(teamId));
    } catch {
      /* sessizce geç */
    }
  };

  return (
    <button
      type="button"
      className={`follow-btn ${on ? "is-on" : ""}`}
      onClick={toggle}
      disabled={!ready}
      aria-pressed={on}
    >
      {on ? "★" : "☆"} {on ? "Takipte" : `${name} takip et`}
    </button>
  );
}
