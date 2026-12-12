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
          <span className="brand-title">POLATTIPS</span>
          <span className="brand-sub">
            <i className="live-dot" aria-hidden="true" />
            {subtitle ?? "Maç önü · gol & korner"}
          </span>
        </span>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />
        <AlertBell />
        <Link className="icon-btn" href="/guvenilir" aria-label={`${preCount} maç önü analiz`}>
          <span className="live-pill">{preCount}</span>
        </Link>
      </div>
    </header>
  );
}
