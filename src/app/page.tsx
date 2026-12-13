import Link from "next/link";

import { AlertBell } from "@/components/AlertBell";
import { DailyCoupon } from "@/components/DailyCoupon";
import { KeepWarm } from "@/components/KeepWarm";
import { ThemeToggle } from "@/components/ThemeToggle";
import { COUPON_KINDS, getCouponBoards, type Coupon, type CouponKind } from "@/lib/coupons";
import { formatKickoffShort } from "@/lib/format";
import { getTodayFeed } from "@/lib/feed";
import { enrichFirstHalfRows, firstHalfBoard, getFirstHalfCalibration } from "@/lib/firstHalf";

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

  const calibration = await getFirstHalfCalibration();
  const firstHalfRows = await enrichFirstHalfRows(
    firstHalfBoard(feed.matches, calibration, 5),
  );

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

        <section className="section">
          <div className="section-head">
            <h2 className="section-title">İY 0.5 Üst Gol · en güvenli maçlar</h2>
            <span className="section-note">ilk yarıda en az 1 gol</span>
          </div>

          {firstHalfRows.length === 0 ? (
            <div className="empty">
              <h3>Uygun maç yok</h3>
              <p>Bugünün fikstüründe başlamamış maç görünmüyor.</p>
            </div>
          ) : (
            <div className="stack">
              {firstHalfRows.map((row, index) => (
                <article className="fh-card" key={row.match.id}>
                  <header className="fh-head">
                    <span className="rank-badge">{index + 1}</span>
                    <div className="fh-teams">
                      <b>
                        {row.match.home.shortName} - {row.match.away.shortName}
                      </b>
                      <em>
                        {row.match.league.flag} {row.match.league.shortName} ·{" "}
                        {formatKickoffShort(row.match.kickoff)}
                      </em>
                    </div>
                    <span className="fh-pct">
                      <b>%{Math.round(row.probability * 100)}</b>
                      <em>İY 0.5 üst</em>
                    </span>
                  </header>

                  <div className="fh-meta">
                    <span>İY gol beklentisi {row.lambda.toFixed(2)}</span>
                    <span>Güven {row.confidence}</span>
                    <span>
                      xG {(row.match.prediction.xgHome + row.match.prediction.xgAway).toFixed(2)}
                    </span>
                  </div>

                  <ul className="fh-reasons">
                    {row.reasons.slice(0, 3).map((reason) => (
                      <li key={reason}>{reason}</li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          )}

          <p className="tabs-note">
            {calibration.source === "sample"
              ? `Gerçek ölçüm: son 3 günün ${calibration.sampleMatches} bitmiş maçının ${calibration.withFirstHalfGoal} tanesinde ilk yarıda gol oldu (%${Math.round(
                  (calibration.empiricalRate ?? 0) * 100,
                )}) · ${calibration.totalGoals} golün ${calibration.firstHalfGoals} tanesi ilk yarıda (%${Math.round(
                  calibration.share * 100,
                )}). Olasılık = Poisson modeli (ağırlık %${Math.round(
                  (1 - calibration.blend) * 100,
                )}) + gerçekleşen oran (ağırlık %${Math.round(calibration.blend * 100)}).`
              : `Model varsayımı: ölçüm için yeterli bitmiş maç yok (taranan maç: ${calibration.sampleMatches}). İlk yarı payı %${Math.round(
                  calibration.share * 100,
                )} kullanıldı; yeterli veri oluşunca otomatik gerçek ölçüme geçer.`}
          </p>
        </section>

        <p className="disclaimer">
          Maçlar ve istatistikler ESPN verisinden alınır (skorboard, maç özeti, takım sezon
          istatistikleri, son 5 maç) ve DraftKings toplam gol oranlarıyla karşılaştırılır. Yüzdeler
          model olasılığıdır; kesin sonuç garantisi yoktur, bahis kararı size aittir.
        </p>
      </main>

      <KeepWarm />
    </div>
  );
}
