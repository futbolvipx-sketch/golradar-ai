import Link from "next/link";

import { AlertBell } from "./AlertBell";
import { ThemeToggle } from "./ThemeToggle";

interface TopBarProps {
  /** Bugünün maç önü (başlamamış) maç sayısı */
  preCount?: number;
  subtitle?: string;
}

export function TopBar({ preCount = 0, subtitle }: TopBarProps) {
  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="26" height="26">
            <circle cx="16" cy="16" r="12" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.5" />
            <circle cx="16" cy="16" r="7" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.75" />
            <circle cx="16" cy="16" r="2.4" fill="currentColor" />
            <line x1="16" y1="16" x2="25" y2="10" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
        <span className="brand-text">
          <span className="brand-title">GOL RADAR AI</span>
          <span className="brand-sub">
            <i className="live-dot" aria-hidden="true" />
            {subtitle ?? "Maç önü analiz · ESPN verisi"}
          </span>
        </span>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />
        <Link className="icon-btn" href="/basar" aria-label="Başarı takibi">
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M8 4h8v5a4 4 0 01-8 0V4z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M8 5H5.5v1.5A3.5 3.5 0 009 10M16 5h2.5v1.5A3.5 3.5 0 0115 10"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.4"
              strokeLinejoin="round"
            />
            <path d="M12 13v4M9 20h6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
        </Link>
        <AlertBell />
        <Link className="icon-btn" href="/guvenilir" aria-label={`${preCount} maç önü analiz`}>
          <span className="live-pill">{preCount}</span>
        </Link>
      </div>
    </header>
  );
}
