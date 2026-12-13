"use client";

import { useState } from "react";

import type { CouponStats, StatsRange } from "@/lib/coupons";

const RANGES: { key: StatsRange; label: string }[] = [
  { key: "day", label: "Günlük" },
  { key: "week", label: "Haftalık" },
  { key: "month", label: "Aylık" },
];

function pct(value: number | null): string {
  return value === null ? "—" : `%${Math.round(value * 100)}`;
}

export function CouponReport({ stats }: { stats: Record<StatsRange, CouponStats> }) {
  const [range, setRange] = useState<StatsRange>("day");
  const current = stats[range];

  return (
    <div className="creport">
      <div className="msw-bar is-compact" role="tablist" aria-label="Rapor aralığı">
        {RANGES.map((item) => (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={range === item.key}
            className={`msw-btn ${range === item.key ? "is-active" : ""}`}
            onClick={() => setRange(item.key)}
          >
            <span className="msw-label">{item.label}</span>
          </button>
        ))}
      </div>

      <section className="score-hero">
        <span className="score-big">{pct(current.rate)}</span>
        <span className="score-label">
          kupon başarı oranı · {current.label} · {current.won + current.lost} sonuçlanan kupon
        </span>
        <div className="score-split">
          <span>
            <b className="is-hit">{current.won}</b>
            Başarılı
          </span>
          <span>
            <b className="is-miss">{current.lost}</b>
            Başarısız
          </span>
          <span>
            <b className="is-pending">{current.pending}</b>
            Beklemede
          </span>
          <span>
            <b className="is-void">{current.voided}</b>
            İptal
          </span>
        </div>
        <p className="creport-total">
          Toplam <b>{current.total}</b> kupon · beklemede olanlar başarı yüzdesine dahil edilmez
        </p>
      </section>

      <section className="section">
        <h2 className="section-title">Bahis türü başarı oranları</h2>
        <ul className="type-rates">
          {current.perType.map((item) => (
            <li key={item.type}>
              <span className="tr-label">{item.label}</span>
              <span className="tr-track">
                <i style={{ width: `${Math.round((item.rate ?? 0) * 100)}%` }} />
              </span>
              <span className="tr-value">
                {pct(item.rate)}
                <em>
                  {item.hits}/{item.picks}
                </em>
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
