import Link from "next/link";

import { AlertBell } from "@/components/AlertBell";
import { CouponBoard } from "@/components/CouponBoard";
import { KeepWarm } from "@/components/KeepWarm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { COUPON_KINDS, getCouponBoards, type Coupon, type ActiveCouponKind } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";
import { fetchLiveMap } from "@/lib/live";

export const dynamic = "force-dynamic";

function pickCoupon(list: Coupon[], kind: ActiveCouponKind): Coupon | null {
  const sameKind = list.filter((coupon) => coupon.kind === kind);
  if (sameKind.length === 0) return null;
  return sameKind[0] ?? null;
}

function timeLabel(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export default async function HomePage() {
  const feed = await getTodayFeed();
  const boards = await getCouponBoards();
  const all = [...boards.fresh, ...boards.started, ...boards.completed];
  const today = all.filter((coupon) => coupon.dateKey === feed.dateKey);

  const byKind = COUPON_KINDS.reduce(
    (acc, kind) => {
      acc[kind] = pickCoupon(today, kind);
      return acc;
    },
    {} as Record<ActiveCouponKind, Coupon | null>,
  );

  // Başlamış maçların canlı istatistikleri ilk boyamada hazır olsun.
  const liveEntries = Array.from(
    new Set(
      Object.values(byKind)
        .filter((coupon): coupon is Coupon => coupon !== null)
        .flatMap((coupon) => coupon.selections)
        .filter((selection) => selection.state !== "pre")
        .map((selection) => `${selection.leagueSlug}:${selection.matchId}`),
    ),
  );
  const initialLive = liveEntries.length > 0 ? await fetchLiveMap(liveEntries, 12) : {};

  const completedToday = today.filter((coupon) => coupon.status === "completed").length;

  return (
    <div className="app">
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
              3 kupon
            </span>
          </span>
        </div>
        <div className="topbar-actions">
          <ThemeToggle />
          <AlertBell />
        </div>
      </header>

      <div className="page-head">
        <div>
          <h1 className="page-title">Günün Kuponları</h1>
          <p className="page-sub">
            {feed.dateLabel} · kupon başına en fazla 4 maç · maçlar kuponlar arasında tekrarlanmaz
            {feed.degraded ? " · maç verisi alınamadı" : ` · ${feed.source === "sportmonks" ? "Sportmonks" : "ESPN"} son tarama ${timeLabel(feed.generatedAt)}`}
          </p>
        </div>
      </div>

      <main className="screen">
        <CouponBoard coupons={byKind} initialLive={initialLive} />

        <Link className="track-btn" href="/basar">
          <span className="track-icon" aria-hidden="true">
            📊
          </span>
          <span className="track-text">
            <b>Kupon Başarı Takibi</b>
            <em>
              {completedToday > 0
                ? `bugün ${completedToday} kupon sonuçlandı · başarı oranları`
                : "başarı oranları · bahis türü isabeti · kupon geçmişi"}
            </em>
          </span>
          <span className="track-arrow" aria-hidden="true">
            →
          </span>
        </Link>

        <p className="tabs-note">
          Yalnızca <b>İY 0.5 üst gol</b>, <b>İY 3.5 üst korner</b> ve <b>7.5 üst maç korneri</b>
          kuponları gösterilir. Her kupon en fazla 4 farklı maç içerir; 1–3 uygun maç varsa eksik kupon oluşturulur.
          Maçlar kuponlar arasında tekrarlanmaz. İY 3.5 korner için sağlayıcının final korner toplamlarıyla
          doğrulanmış ilk yarı olay kayıtları kullanılır. Model, sağlayıcı sunduğu ölçüde son 5 H2H maçını ve
          ev sahibinin son 10 lig iç saha maçını ve deplasman takımının son 10 lig deplasman maçını değerlendirir. Veri veya güven
          eşiği yetmezse seçim uydurulmaz. Canlı maçlarda
          dakika, skor ve mevcut istatistikler gösterilir.
        </p>

        <p className="disclaimer">
          Maçlar ve mevcut istatistikler {feed.source === "sportmonks" ? "Sportmonks" : "ESPN"} sağlayıcısından alınır.
          Yüzdeler model olasılığıdır; kesin sonuç garantisi yoktur, bahis kararı size aittir.
        </p>
      </main>

      <KeepWarm />
    </div>
  );
}
