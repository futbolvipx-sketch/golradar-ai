"use client";

import { useState, type ReactNode } from "react";

export interface MarketPane {
  key: string;
  label: string;
  sub: string;
  icon: string;
  content: ReactNode;
}

/**
 * Piyasa düğmeleri: 2.5 Üst Gol · 7.5 / 8.5 / 9.5 Üst Korner · İY 1.5 Üst Gol.
 * Tüm içerik sunucuda bir kez üretilir, geçiş tamamen tarayıcıda yapılır →
 * düğmeye basınca ağ isteği yok, gecikme yok.
 */
export function MarketSwitcher({ panes }: { panes: MarketPane[] }) {
  const [active, setActive] = useState(panes[0]?.key ?? "");

  const dense = panes.length > 3;

  return (
    <div className="msw">
      <div className={`msw-bar ${dense ? "is-dense" : ""}`} role="tablist" aria-label="Piyasa seçimi">
        {panes.map((pane) => (
          <button
            key={pane.key}
            type="button"
            role="tab"
            aria-selected={active === pane.key}
            className={`msw-btn ${active === pane.key ? "is-active" : ""}`}
            onClick={() => setActive(pane.key)}
          >
            <span className="msw-icon" aria-hidden="true">
              {pane.icon}
            </span>
            <span className="msw-label">{pane.label}</span>
            <span className="msw-sub">{pane.sub}</span>
          </button>
        ))}
      </div>

      {panes.map((pane) => (
        <div
          key={pane.key}
          role="tabpanel"
          hidden={active !== pane.key}
          className="msw-pane"
          aria-label={pane.label}
        >
          {pane.content}
        </div>
      ))}
    </div>
  );
}
