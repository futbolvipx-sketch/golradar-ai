import Link from "next/link";

import { AlertBell } from "@/components/AlertBell";
import { CouponBoard } from "@/components/CouponBoard";
import { KeepWarm } from "@/components/KeepWarm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { COUPON_KINDS, getCouponBoards, type Coupon, type CouponKind } from "@/lib/coupons";
import { getMixedBoard } from "@/lib/mixed";
import { getTodayFeed } from "@/lib/feed";
import { fetchLiveMap } from "@/lib/live";

export const dynamic = "force-dynamic";

function pickCoupon(list: Coupon[], kind: CouponKind): Coupon | null {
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
    {} as Record<CouponKind, Coupon | null>,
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

  const mixed = getMixedBoard(15, feed.dateKey, feed.matches);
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
              4 kupon + karışık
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
            {feed.dateLabel} · her kupon 4 farklı maç · maçlar kuponlar arasında tekrarlanmaz
            {feed.degraded ? " · ESPN verisi alınamadı" : ` · ESPN son tarama ${timeLabel(feed.generatedAt)}`}
          </p>
        </div>
      </div>

      <main className="screen">
        <CouponBoard coupons={byKind} mixed={mixed} initialLive={initialLive} />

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
          Gol, maç korneri ve iki ilk yarı türünün her birinde <b>tek 4 maçlık kupon</b> kurulur; karışık
          bölümde de 4 maç bulunur. Aynı maç hiçbir kuponda tekrar kullanılmaz. İY 3.5 korner için yalnız
          ESPN'in final korner toplamlarıyla doğrulanan ilk yarı olay kayıtları kullanılır. Dört uygun ve
          ayrı maç bulunamazsa olasılık eşiklerini düşürmek veya seçim uydurmak yerine o kupon yayımlanmaz.
          Maç başladığında dakika, skor, şut, isabetli şut, korner, topla oynama ve ilk yarı golleri
          canlı gösterilir.
        </p>

        <p className="disclaimer">
          Maçlar ve istatistikler ESPN verisinden alınır (skorboard, canlı maç özeti, takım sezon
          istatistikleri, son 5 maç) ve DraftKings toplam gol oranlarıyla karşılaştırılır. Yüzdeler
          model olasılığıdır; kesin sonuç garantisi yoktur, bahis kararı size aittir.
        </p>
      </main>

      <KeepWarm />
    </div>
  );
}
