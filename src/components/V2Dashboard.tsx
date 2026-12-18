"use client";

import { useCallback, useEffect, useMemo, useState } from "react";

import type { LiveStatsPayload } from "@/lib/live";
import { MIXED_LABEL, type Coupon, type CouponKind, type MixedBoard as MixedBoardData, type MixedPick } from "@/lib/coupon-types";

type Tab = CouponKind | "mixed";

type PickView = {
  id: string;
  key: string;
  home: string;
  away: string;
  league: string;
  kickoff: string;
  market: string;
  probability: number;
  state: "pre" | "in" | "post";
  minute: number | null;
  score: string | null;
  outcome: string;
};

const TABS: { id: Tab; label: string }[] = [
  { id: "goal", label: "2.5 Üst" },
  { id: "corner", label: "7.5 Korner" },
  { id: "ht05", label: "İY 0.5" },
  { id: "mixed", label: "Karışık" },
];

const COUPON_NAMES: Record<CouponKind, string> = {
  goal: "Maç toplamı 2.5 üst",
  corner: "Toplam korner 7.5 üst",
  ht05: "İlk yarı 0.5 üst gol",
};

function toPercent(probability: number): string {
  return `${Math.round(probability * 100)}%`;
}

function formatClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Saat bilgisi yok";
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function stat(value: number | null | undefined, suffix = ""): string {
  return value === null || value === undefined ? "—" : `${value}${suffix}`;
}

function asMixedView(pick: MixedPick): PickView {
  return {
    id: pick.id,
    key: `${pick.leagueSlug}:${pick.matchId}`,
    home: pick.home,
    away: pick.away,
    league: pick.league,
    kickoff: pick.kickoff,
    market: MIXED_LABEL[pick.market] ?? pick.label,
    probability: pick.probability,
    state: pick.state,
    minute: null,
    score: pick.actual,
    outcome: pick.outcome,
  };
}

function asCouponView(coupon: Coupon): PickView[] {
  return coupon.selections.map((selection) => ({
    id: `${coupon.id}:${selection.matchId}`,
    key: `${selection.leagueSlug}:${selection.matchId}`,
    home: selection.home,
    away: selection.away,
    league: selection.league,
    kickoff: selection.kickoff,
    market: selection.label,
    probability: selection.probability,
    state: selection.state,
    minute: selection.minute,
    score: selection.score,
    outcome: selection.outcome,
  }));
}

function scoreFromLive(item?: LiveStatsPayload): string | null {
  if (!item || item.homeScore === null || item.awayScore === null) return null;
  return `${item.homeScore}-${item.awayScore}`;
}

function Stats({ data }: { data?: LiveStatsPayload }) {
  return (
    <div className="v2-live-stats" aria-label="Canlı maç istatistikleri">
      <div className="v2-live-head">
        <b>CANLI MAÇ İSTATİSTİKLERİ</b>
        <span>Ev sahibi · Deplasman</span>
      </div>
      <span>Şut <b>{stat(data?.home.shots)} – {stat(data?.away.shots)}</b></span>
      <span>İsabetli şut <b>{stat(data?.home.shotsOnTarget)} – {stat(data?.away.shotsOnTarget)}</b></span>
      <span>Korner <b>{stat(data?.home.corners)} – {stat(data?.away.corners)}</b></span>
      <span>Topla oynama <b>{stat(data?.home.possession, "%")} – {stat(data?.away.possession, "%")}</b></span>
      <span>Goller <b>{stat(data?.goals)} · İY {stat(data?.firstHalfGoals)}</b></span>
      <span>Durum <b>{data?.statusDetail || (data?.minute ? `${data.minute}'` : "Veri bekleniyor")}</b></span>
    </div>
  );
}

export function V2Dashboard({
  dateLabel,
  coupons,
  mixed,
}: {
  dateLabel: string;
  coupons: Partial<Record<CouponKind, Coupon>>;
  mixed: MixedBoardData;
}) {
  const [tab, setTab] = useState<Tab>("goal");
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [live, setLive] = useState<Record<string, LiveStatsPayload>>({});
  const [updated, setUpdated] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    try {
      const saved = localStorage.getItem("polattips-theme-v2");
      if (saved === "dark" || saved === "light") setTheme(saved);
    } catch {
      // Tema tercihi yerel depolama kapalıysa gündüz olarak kalır.
    }
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("polattips-theme-v2", theme);
    } catch {
      // Tema seçimi bu oturumda çalışmaya devam eder.
    }
  }, [theme]);

  const picks = useMemo(() => {
    if (tab === "mixed") return (mixed.today ?? []).map(asMixedView);
    const coupon = coupons[tab];
    return coupon ? asCouponView(coupon) : [];
  }, [tab, coupons, mixed]);

  const keys = useMemo(() => Array.from(new Set(picks.map((pick) => pick.key))).slice(0, 6), [picks]);

  const refreshLive = useCallback(async () => {
    if (keys.length === 0) return;
    setLoading(true);
    try {
      const response = await fetch(`/api/live?m=${encodeURIComponent(keys.join(","))}`, { cache: "no-store" });
      if (!response.ok) return;
      const body = (await response.json()) as { items?: LiveStatsPayload[] };
      const next: Record<string, LiveStatsPayload> = {};
      for (const item of body.items ?? []) next[item.key] = item;
      setLive((previous) => ({ ...previous, ...next }));
      setUpdated(new Date().toLocaleTimeString("tr-TR", { hour12: false }));
    } catch {
      // Ağ hatasında mevcut skor ve istatistikler korunur.
    } finally {
      setLoading(false);
    }
  }, [keys]);

  useEffect(() => {
    void refreshLive();
    const hasLiveMatch = picks.some((pick) => pick.state === "in" || live[pick.key]?.state === "in");
    const timer = window.setInterval(refreshLive, hasLiveMatch ? 10_000 : 60_000);
    return () => window.clearInterval(timer);
  }, [refreshLive, picks, live]);

  const liveCount = picks.filter((pick) => pick.state === "in" || live[pick.key]?.state === "in").length;
  const selectedCoupon = tab === "mixed" ? null : coupons[tab];

  return (
    <main className="v2-app">
      <header className="v2-header">
        <a className="v2-brand" href="/v2" aria-label="PolatTips ana sayfa">
          <span className="v2-mark">P</span>
          <span><b>POLATTIPS</b><small>MAÇ TAKİP MERKEZİ</small></span>
        </a>
        <div className="v2-header-actions">
          <button className={`v2-theme-btn ${theme === "light" ? "active" : ""}`} onClick={() => setTheme("light")} aria-label="Gündüz modu">☀️</button>
          <button className={`v2-theme-btn ${theme === "dark" ? "active" : ""}`} onClick={() => setTheme("dark")} aria-label="Gece modu">🌙</button>
        </div>
      </header>

      <section className="v2-intro">
        <div>
          <p className="v2-eyebrow">{dateLabel}</p>
          <h1>Günün kuponları</h1>
          <p className="v2-subtitle">Her kupon üç maçtan oluşur. Tahminler olasılık gösterir; garanti değildir.</p>
        </div>
        <div className="v2-live-pill"><i /> {liveCount ? `${liveCount} maç canlı` : "Canlı takip hazır"}</div>
      </section>

      <nav className="v2-tabs" aria-label="Kupon türü">
        {TABS.map((item) => (
          <button key={item.id} className={tab === item.id ? "selected" : ""} onClick={() => setTab(item.id)}>
            {item.label}
          </button>
        ))}
      </nav>

      <section className="v2-section-head">
        <div>
          <p className="v2-eyebrow">{tab === "mixed" ? "PAZARLAR KARIŞIK" : "TEK PAZAR"}</p>
          <h2>{tab === "mixed" ? "Karışık kupon" : selectedCoupon ? COUPON_NAMES[tab] : TABS.find((item) => item.id === tab)?.label}</h2>
        </div>
        <button className="v2-refresh" onClick={() => void refreshLive()} disabled={loading}>
          {loading ? "Güncelleniyor…" : "Yenile"}
        </button>
      </section>

      {picks.length === 0 ? (
        <div className="v2-empty">
          <span>⚽</span>
          <b>{tab === "mixed" ? "Bugün için karışık tahmin yok" : "Bu türde bugün kupon yok"}</b>
          <p>Üç uygun maç bulunmadığında kupon oluşturulmaz. Tahmin veya istatistik uydurulmaz.</p>
        </div>
      ) : (
        <div className="v2-pick-list">
          {picks.map((pick) => {
            const info = live[pick.key];
            const isLive = pick.state === "in" || info?.state === "in";
            const score = scoreFromLive(info) ?? pick.score;
            const minute = info?.minute ?? pick.minute;
            return (
              <article className={`v2-match-card ${isLive ? "is-live" : ""}`} key={pick.id}>
                <div className="v2-match-top">
                  <span className="v2-kickoff">{formatClock(pick.kickoff)}</span>
                  <span className={`v2-state ${isLive ? "live" : ""}`}>{isLive ? (minute ?? info?.minute) !== null && (minute ?? info?.minute) !== undefined ? `${minute ?? info?.minute}'` : "CANLI" : pick.state === "post" ? "TAMAMLANDI" : "BAŞLAMADI"}</span>
                </div>
                <div className="v2-teams">
                  <b>{pick.home}</b>
                  <strong>{score ?? "–"}</strong>
                  <b>{pick.away}</b>
                </div>
                <div className="v2-market-row">
                  <span className="v2-market-label">{pick.market}</span>
                  <span className="v2-prob">Model {toPercent(pick.probability)}</span>
                </div>
                <p className="v2-league">{pick.league}</p>
                {isLive ? <Stats data={info} /> : null}
              </article>
            );
          })}
        </div>
      )}

      <footer className="v2-footer">
        <span>{updated ? `Son veri kontrolü ${updated}` : "Canlı veriler maç kaynağından alınır"}</span>
        <span>Sağlayıcı verisi gelmezse alanlar boş görünür; sonuç uydurulmaz.</span>
      </footer>
    </main>
  );
}
