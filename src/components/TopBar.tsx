import Link from "next/link";

import { ThemeToggle } from "./ThemeToggle";

interface TopBarProps {
  liveCount: number;
  subtitle?: string;
}

export function TopBar({ liveCount, subtitle }: TopBarProps) {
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
            {subtitle ?? "Gerçek veri · ESPN canlı akış"}
          </span>
        </span>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />
        <Link className="icon-btn" href="/canli" aria-label={`${liveCount} canlı maç`}>
          <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              d="M18 8.5a6 6 0 10-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5z"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path d="M10 19a2.2 2.2 0 004 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
          </svg>
          {liveCount > 0 ? (
            <span className="badge-count">{liveCount > 99 ? "99+" : liveCount}</span>
          ) : null}
        </Link>
      </div>
    </header>
  );
}
