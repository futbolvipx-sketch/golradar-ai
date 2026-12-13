"use client";

import Link from "next/link";
import { useMemo, useState } from "react";

export interface FilterRow {
  id: string;
  title: string;
  sub: string;
  kickoff: string;
  over25: number;
  corner75: number;
  corner85: number;
  corner95: number;
  ht15: number;
  confidence: number;
}

const MODES = [
  { key: "tumu", label: "Tümü" },
  { key: "over25", label: "2.5 Üst" },
  { key: "c75", label: "7.5 Korner" },
  { key: "c85", label: "8.5 Korner" },
  { key: "c95", label: "9.5 Korner" },
  { key: "ht15", label: "İY 1.5 Üst" },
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
    if (mode === "over25") return list.sort((a, b) => b.over25 - a.over25);
    if (mode === "c75") return list.sort((a, b) => b.corner75 - a.corner75);
    if (mode === "c85") return list.sort((a, b) => b.corner85 - a.corner85);
    if (mode === "c95") return list.sort((a, b) => b.corner95 - a.corner95);
    if (mode === "ht15") return list.sort((a, b) => b.ht15 - a.ht15);
    return list.sort((a, b) => b.over25 - a.over25);
  }, [rows, mode]);

  return (
    <div className="pfilter">
      <div className="msw-bar is-dense" role="tablist" aria-label="Öneri filtresi">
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
            mode === "c75"
              ? { label: "7.5 Korner", value: pct(row.corner75) }
              : mode === "c85"
                ? { label: "8.5 Korner", value: pct(row.corner85) }
                : mode === "c95"
                  ? { label: "9.5 Korner", value: pct(row.corner95) }
                  : mode === "ht15"
                    ? { label: "İY 1.5 Üst", value: pct(row.ht15) }
                    : { label: "2.5 Üst", value: pct(row.over25) };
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
                  <i className={mode === "over25" ? "is-hot" : ""}>2.5 %{pct(row.over25)}</i>
                  <i className={mode === "c75" ? "is-hot" : ""}>7.5k %{pct(row.corner75)}</i>
                  <i className={mode === "c85" ? "is-hot" : ""}>8.5k %{pct(row.corner85)}</i>
                  <i className={mode === "c95" ? "is-hot" : ""}>9.5k %{pct(row.corner95)}</i>
                  <i className={mode === "ht15" ? "is-hot" : ""}>İY1.5 %{pct(row.ht15)}</i>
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
