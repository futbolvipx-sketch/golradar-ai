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
<img src="/icons/tahminx-lion.svg" width="30" height="30" alt="" />
        </span>
        <span className="brand-text">
          <span className="brand-title">TAHMINX</span>
          <span className="brand-sub">
            <i className="live-dot" aria-hidden="true" />
            {subtitle ?? "3 kupon"}
          </span>
        </span>
      </div>

      <div className="topbar-actions">
        <ThemeToggle />
        <AlertBell />
        <span className="icon-btn" aria-label={`Bugün ${preCount} maç önü maç`}>
          <span className="live-pill">{preCount}</span>
        </span>
      </div>
    </header>
  );
}
