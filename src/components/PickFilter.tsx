"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface FilterRow {
  id: string;
  title: string;
  sub: string;
  kickoff: string;
  over15: number;
  over25: number;
  corner: number;
  cornerLabel: string;
  goalScore: number;
  cornerScore: number;
  confidence: number;
}

const MODES = [
  { key: "tumu", label: "Tümü" },
  { key: "15", label: "1.5 Üst" },
  { key: "25", label: "2.5 Üst" },
  { key: "korner", label: "Korner Üst" },
] as const;

type Mode = (typeof MODES)[number]["key"];

function pct(value: number): number {
  return Math.round(value * 100);
}

/**
 * Tüm maç önü önerileri: filtre düğmeleri tamamen tarayıcıda çalışır,
 * sunucuya gidip gelmez → tıklama gecikmesi yok.
 */
export function PickFilter({ rows }: { rows: FilterRow[] }) {
  const [mode, setMode] = useState<Mode>("tumu");

  const sorted = useMemo(() => {
    const list = [...rows];
    if (mode === "15") return list.sort((a, b) => b.over15 - a.over15 || b.goalScore - a.goalScore);
    if (mode === "25") return list.sort((a, b) => b.over25 - a.over25 || b.goalScore - a.goalScore);
    if (mode === "korner") return list.sort((a, b) => b.corner - a.corner || b.cornerScore - a.cornerScore);
    return list.sort((a, b) => Math.max(b.over15, b.over25, b.corner) - Math.max(a.over15, a.over25, a.corner));
  }, [rows, mode]);

  return (
    <div className="pfilter">
      <div className="msw-bar is-compact" role="tablist" aria-label="Öneri filtresi">
        {MODES.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={mode === item.key}
            className={`msw-btn ${mode === item.key ? "is-active" : ""}`}
            onClick={() => setMode(item.key)}
          >
            <span className="msw-label">{item.label}</span>
          </button>
        ))}
      </div>

      <p className="pfilter-count">
        <b>{sorted.length}</b> maç önü · sıralama yüzdeye göre (en yüksek üstte)
      </p>

      <div className="stack">
        {sorted.map((row, index) => {
          const main =
            mode === "15"
              ? { label: "1.5 Üst", value: pct(row.over15) }
              : mode === "25"
                ? { label: "2.5 Üst", value: pct(row.over25) }
                : mode === "korner"
                  ? { label: row.cornerLabel, value: pct(row.corner) }
                  : { label: "1.5 Üst", value: pct(row.over15) };
          return (
            <Link className="pick-row" key={row.id} href={`/mac/${row.id}`}>
              <span className="rank-badge" style={{ fontSize: "0.68rem" }}>
                {index + 1}
              </span>
              <span className="pick-main">
                <span className="pick-title">{row.title}</span>
                <span className="pick-sub">
                  {row.kickoff} · {row.sub}
                </span>
                <span className="prow-chips">
                  <i className={mode === "15" ? "is-hot" : ""}>1.5 %{pct(row.over15)}</i>
                  <i className={mode === "25" ? "is-hot" : ""}>2.5 %{pct(row.over25)}</i>
                  <i className={mode === "korner" ? "is-hot" : ""}>
                    {row.cornerLabel.replace(" korner", "")} %{pct(row.corner)}
                  </i>
                </span>
              </span>
              <span className="pick-right">
                <span className="pick-prob">{main.value}%</span>
                <span className="pick-conf">{main.label}</span>
              </span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
