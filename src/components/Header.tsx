import Link from "next/link";

interface HeaderProps {
  source: "db" | "demo";
  modelVersion: string;
}

export function Header({ source, modelVersion }: HeaderProps) {
  return (
    <header className="site-header">
      <Link className="brand" href="/">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 32 32" width="30" height="30">
            <circle cx="16" cy="16" r="13" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.45" />
            <circle cx="16" cy="16" r="8" fill="none" stroke="currentColor" strokeWidth="1.5" opacity="0.7" />
            <circle cx="16" cy="16" r="2.6" fill="currentColor" />
            <line x1="16" y1="16" x2="26" y2="9" stroke="currentColor" strokeWidth="2" strokeLinecap="round" />
          </svg>
        </span>
        <span className="brand-text">
          <strong>GOL RADAR</strong>
          <em>AI</em>
        </span>
      </Link>

      <nav className="site-nav" aria-label="Ana menü">
        <Link href="/">Panel</Link>
        <Link href="/#fikstür">Fikstür</Link>
        <Link href="/#motor">Motor</Link>
        <a href="/api/matches" target="_blank" rel="noreferrer">
          API
        </a>
      </nav>

      <div className="header-badges">
        <span className={`chip chip-${source}`}>{source === "db" ? "PostgreSQL" : "demo veri"}</span>
        <span className="chip chip-model" title={`Model sürümü: ${modelVersion}`}>{modelVersion}</span>
      </div>
    </header>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="footer-inner">
        <p>
          <strong>GOL RADAR AI</strong> — Poisson dağılımı + Dixon-Coles düzeltmesiyle çalışan
          açık bir olasılık motoru. Tüm çıktılar istatistiksel model sonucudur; kesin sonuç
          garantisi yoktur ve bahis tavsiyesi değildir.
        </p>
        <p className="footer-meta">
          <span>18+ · Sorumlu oyun</span>
          <span>·</span>
          <span>Model: poisson-radar-1.2</span>
          <span>·</span>
          <span>Next.js · Drizzle · PostgreSQL</span>
        </p>
      </div>
    </footer>
  );
}
