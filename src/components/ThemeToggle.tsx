"use client";

import { useEffect, useState } from "react";

const STORAGE_KEY = "polattips-theme";
const LEGACY_KEY = "golradar-theme";
type Theme = "dark" | "light";

function apply(theme: Theme): void {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.style.colorScheme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", theme === "light" ? "#f1f7f2" : "#12100f");
}

export function ThemeToggle() {
  const [theme, setTheme] = useState<Theme>("light");
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = window.localStorage.getItem(STORAGE_KEY);
      if (stored === null) {
        stored = window.localStorage.getItem(LEGACY_KEY);
        if (stored !== null) window.localStorage.setItem(STORAGE_KEY, stored);
      }
    } catch {
      stored = null;
    }
    const initial: Theme = stored === "dark" ? "dark" : "light";
    setTheme(initial);
    apply(initial);
    setReady(true);
  }, []);

  const pick = (next: Theme) => {
    setTheme(next);
    apply(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* gizli mod: tema yalnızca bu oturumda kalır */
    }
  };

  return (
    <div className={`theme-seg ${ready ? "is-ready" : ""}`} role="group" aria-label="Tema">
      <button
        type="button"
        className={`theme-opt ${theme === "light" ? "is-active" : ""}`}
        aria-label="Gündüz modu"
        title="Gündüz modu"
        aria-pressed={theme === "light"}
        onClick={() => pick("light")}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" strokeWidth="1.7" />
          <g stroke="currentColor" strokeWidth="1.7" strokeLinecap="round">
            <path d="M12 3.2v1.9M12 18.9v1.9M3.2 12h1.9M18.9 12h1.9M5.7 5.7l1.3 1.3M17 17l1.3 1.3M18.3 5.7L17 7M7 17l-1.3 1.3" />
          </g>
        </svg>
        <span>Gündüz</span>
      </button>
      <button
        type="button"
        className={`theme-opt ${theme === "dark" ? "is-active" : ""}`}
        aria-label="Gece modu"
        title="Gece modu"
        aria-pressed={theme === "dark"}
        onClick={() => pick("dark")}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
          <path
            d="M20 14.5A8.5 8.5 0 019.5 4a8.5 8.5 0 1010.5 10.5z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="round"
          />
        </svg>
        <span>Gece</span>
      </button>
    </div>
  );
}
