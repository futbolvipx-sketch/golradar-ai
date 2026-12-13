"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const ITEMS = [
  {
    href: "/",
    label: "Ana Sayfa",
    icon: (
      <path
        d="M4 11.5L12 5l8 6.5V19a1 1 0 01-1 1h-4v-5H9v5H5a1 1 0 01-1-1v-7.5z"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    ),
  },
  {
    href: "/kuponlar",
    label: "Kuponlar",
    icon: (
      <>
        <path
          d="M4 9.5a2.5 2.5 0 010-5h16a2.5 2.5 0 010 5v0a2.5 2.5 0 000 5v0a2.5 2.5 0 010 5H4a2.5 2.5 0 010-5v0a2.5 2.5 0 000-5v0z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinejoin="round"
        />
        <path d="M9 8v8M14 8v8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" opacity="0.6" />
      </>
    ),
  },
  {
    href: "/ilk-yari",
    label: "İY 1.5",
    icon: (
      <>
        <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.6" />
        <path
          d="M12 3.5v8.5H20"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <circle cx="12" cy="12" r="1.6" fill="currentColor" />
      </>
    ),
  },
  {
    href: "/guvenilir",
    label: "Maç Önü",
    icon: (
      <>
        <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="12" cy="12" r="4" fill="none" stroke="currentColor" strokeWidth="1.7" />
        <circle cx="12" cy="12" r="1.4" fill="currentColor" />
      </>
    ),
  },
  {
    href: "/basar",
    label: "Başarı",
    icon: <path d="M7 20V11M12 20V5M17 20v-6" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" />,
  },
];

export function BottomNav() {
  const pathname = usePathname();

  return (
    <nav className="bottom-nav" aria-label="Ana sekmeler">
      {ITEMS.map((item) => {
        const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
        return (
          <Link
            key={item.href}
            href={item.href}
            prefetch
            className={`nav-item ${active ? "is-active" : ""}`}
            aria-current={active ? "page" : undefined}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true">
              {item.icon}
            </svg>
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}
