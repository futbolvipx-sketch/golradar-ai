export default function Loading() {
  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-text">
            <span className="brand-title">POLATTIPS</span>
            <span className="brand-sub">yükleniyor…</span>
          </span>
        </div>
      </header>
      <main className="screen">
        <div className="skel" aria-hidden="true">
          <div className="skel-bar" />
          <div className="skel-card" />
          <div className="skel-card" />
          <div className="skel-card" />
        </div>
      </main>
    </div>
  );
}
