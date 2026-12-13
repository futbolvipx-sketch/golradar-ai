import { AlertBell } from "@/components/AlertBell";
import { DailyCoupon } from "@/components/DailyCoupon";
import { KeepWarm } from "@/components/KeepWarm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { COUPON_KINDS, getCouponBoards, type Coupon, type CouponKind } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

function pickCoupon(list: Coupon[], kind: CouponKind): Coupon | null {
  const sameKind = list.filter((coupon) => coupon.kind === kind);
  if (sameKind.length === 0) return null;
  const active = sameKind.find((coupon) => coupon.status !== "completed");
  return active ?? sameKind[0]!;
}

export default async function HomePage() {
  const feed = await getTodayFeed();
  const boards = await getCouponBoards();
  const all = [...boards.fresh, ...boards.started, ...boards.completed];

  // Ekranda her zaman bugünün kuponları gösterilir (dün kalanlar arka planda notlanır).
  const today = all.filter((coupon) => coupon.dateKey === feed.dateKey);
  const coupons = COUPON_KINDS.map((kind) => ({ kind, coupon: pickCoupon(today, kind) }));
  const dayLabel =
    coupons.find((item) => item.coupon)?.coupon?.periodLabel ?? `${feed.dateLabel} · günün kuponu`;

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
              Günün 2 kuponu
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
          <p className="page-sub">{dayLabel}</p>
        </div>
      </div>

      <main className="screen">
        <div className="stack">
          {coupons.map(({ kind, coupon }) =>
            coupon ? (
              <DailyCoupon key={coupon.id} coupon={coupon} />
            ) : (
              <section className="coupon daily" key={kind}>
                <header className="cp-head">
                  <div className="cp-title">
                    <b>{kind === "goal" ? "Gol Kuponu" : "Korner Kuponu"}</b>
                    <em>3 maç · hazırlanıyor</em>
                  </div>
                  <span className="cp-result is-pending">Hazırlanıyor</span>
                </header>
                <p className="cp-reason">
                  Bugünün maçları taranıyor. Yeterli maç önü maç oluştuğunda kupon otomatik
                  kurulacak. (Veri kaynağı: ESPN)
                </p>
              </section>
            ),
          )}
        </div>

        <p className="tabs-note">
          Her gün iki kupon: <b>2.5 üst gol</b> ve <b>8.5 üst korner</b>, her biri 3 maçtan. Seçim
          gün içinde değişmez; maç başlayınca kartta dakika/skor, bitince sonuç yazar.
        </p>
      </main>

      <p className="disclaimer">
        Maçlar ve istatistikler ESPN verisinden alınır (skorboard, maç özeti, takım sezon
        istatistikleri) ve DraftKings toplam gol oranlarıyla karşılaştırılır. Yüzdeler model
        olasılığıdır; kesin sonuç garantisi yoktur, bahis kararı size aittir.
      </p>

      <KeepWarm />
    </div>
  );
}
