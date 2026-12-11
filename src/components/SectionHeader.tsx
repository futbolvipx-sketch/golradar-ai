import Link from "next/link";
import type { ReactNode } from "react";

interface SectionHeaderProps {
  title: string;
  icon?: ReactNode;
  href?: string;
  linkLabel?: string;
  note?: string;
}

export function SectionHeader({ title, icon, href, linkLabel = "Tümü", note }: SectionHeaderProps) {
  return (
    <div className="section-head">
      <h2 className="section-title">
        {icon ? <span className="bolt">{icon}</span> : null}
        {title}
        {note ? <span className="pick-conf" style={{ marginLeft: 4 }}>{note}</span> : null}
      </h2>
      {href ? (
        <Link className="section-link" href={href}>
          {linkLabel}
          <svg viewBox="0 0 20 20" width="13" height="13" aria-hidden="true">
            <path
              d="M7 5l5 5-5 5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </Link>
      ) : null}
    </div>
  );
}

export const BoltIcon = (
  <svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true">
    <path d="M13 2L4.5 13.5H11l-1 8.5L19.5 10H13l1-8z" fill="currentColor" />
  </svg>
);

export function RadarOrb() {
  return (
    <span className="radar-orb" aria-hidden="true">
      <svg viewBox="0 0 80 80">
        <circle cx="40" cy="40" r="36" fill="none" stroke="rgba(53,224,122,0.22)" strokeWidth="1" />
        <circle cx="40" cy="40" r="25" fill="none" stroke="rgba(53,224,122,0.35)" strokeWidth="1" />
        <circle cx="40" cy="40" r="14" fill="none" stroke="rgba(53,224,122,0.55)" strokeWidth="1" />
        <circle className="orb-pulse" cx="40" cy="40" r="7" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <circle cx="40" cy="40" r="2.6" fill="currentColor" />
        <line
          className="orb-pulse"
          x1="40"
          y1="40"
          x2="66"
          y2="20"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}
