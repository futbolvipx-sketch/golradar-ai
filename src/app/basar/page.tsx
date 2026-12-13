import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { CouponReport } from "@/components/CouponReport";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { getCouponBoards, getCouponStats, type StatsRange } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";
import type { AnalyzedMatch } from "@/lib/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Başarı Takibi",
  description:
    "Kuponların gerçek sonuçlarla karşılaştırması, bahis türü bazında isabet oranları ve günlük/haftalık/aylık rapor.",
};

interface LineGrade {
  picks: number;
  hits: number;
  rate: number | null;
}

/** Bitmiş maçlarda modelin kendi 2.5 üst önerisini gerçek skorla notlar */
function gradeOver25(matches: AnalyzedMatch[], threshold: number): LineGrade {
  let picks = 0;
  let hits = 0;
  for (const match of matches) {
    if (match.goalProb.over25 < threshold) continue;
    picks += 1;
    if (match.home.score + match.away.score > 2.5) hits += 1;
  }
  return { picks, hits, rate: picks > 0 ? hits / picks : null };
}

const RESULT_TEXT = {
  won: { text: "Başarılı", cls: "is-hit" },
  lost: { text: "Başarısız", cls: "is-miss" },
  pending: { text: "Beklemede", cls: "is-pending" },
  void: { text: "İptal", cls: "is-void" },
} as const;

export default async function SuccessPage() {
  const feed = await getTodayFeed();
  const boards = await getCouponBoards();
  const stats: Record<StatsRange, ReturnType<typeof getCouponStats>> = {
    day: getCouponStats("day"),
    week: getCouponStats("week"),
    month: getCouponStats("month"),
  };

  const finished = feed.matches.filter((match) => match.state === "post");
  const modelOver25 = gradeOver25(finished, 0.6);
  const history = boards.completed;

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Başarı Takibi</h1>
          <p className="page-sub">
            Kuponlar gerçek skor/istatistiklerle otomatik notlanır · {history.length} tamamlanan kupon
          </p>
        </div>
      </div>

      <main className="screen">
        <CouponReport stats={stats} />

        <section className="section">
          <SectionHeader title="Kupon geçmişi" note={`${history.length} kupon`} />
          {history.length === 0 ? (
            <div className="empty">
              <h3>Henüz tamamlanan kupon yok</h3>
              <p>Kupondaki bütün maçlar bittiğinde sonuç buraya otomatik aktarılır.</p>
              <Link className="cta cta-ghost" href="/kuponlar">
                Kuponlara git
              </Link>
            </div>
          ) : (
            <div className="stack">
              {history.map((coupon) => {
                const result = RESULT_TEXT[coupon.result];
                return (
                  <article className="result-card" key={coupon.id}>
                    <header className="rc-head">
                      <b>
                        {coupon.kind === "corner" ? "Korner" : "Gol"} Kuponu #{coupon.number} ·{" "}
                        {coupon.periodLabel}
                      </b>
                      <span className={`cp-result ${result.cls}`}>{result.text}</span>
                    </header>
                    <p className="rc-meta">
                      {coupon.dateKey.slice(6, 8)}.{coupon.dateKey.slice(4, 6)}.{coupon.dateKey.slice(0, 4)} ·
                      kupon olasılığı %{Math.round(coupon.probability * 100)}
                    </p>
                    <ul className="rc-list">
                      {coupon.selections.map((selection) => (
                        <li key={`${coupon.id}-${selection.matchId}`}>
                          <span className="rc-match">
                            {selection.home} - {selection.away}
                          </span>
                          <span className="rc-type">{selection.label}</span>
                          <span className="rc-prob">%{Math.round(selection.probability * 100)}</span>
                          <span
                            className={`rc-outcome ${
                              selection.outcome === "hit"
                                ? "is-hit"
                                : selection.outcome === "miss"
                                  ? "is-miss"
                                  : "is-void"
                            }`}
                          >
                            {selection.actual ?? "—"}
                          </span>
                        </li>
                      ))}
                    </ul>
                    {coupon.reason ? <p className="rc-reason">{coupon.reason}</p> : null}
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="section">
          <SectionHeader title="Model karnesi" note={`${finished.length} bitmiş maç`} />
          <div className="karna">
            <div className="karna-card">
              <span>2.5 üst (%60+)</span>
              <b>{modelOver25.rate === null ? "—" : `%${Math.round(modelOver25.rate * 100)}`}</b>
              <em>
                {modelOver25.hits}/{modelOver25.picks} tuttu
              </em>
            </div>
            <div className="karna-card">
              <span>Bugünün maçları</span>
              <b>{finished.length}</b>
              <em>{feed.stats.upcoming} maç önü bekliyor</em>
            </div>
            <div className="karna-card">
              <span>Kupon (bugün)</span>
              <b>{stats.day.total}</b>
              <em>{stats.day.won + stats.day.lost} sonuçlandı</em>
            </div>
          </div>
        </section>

        <p className="disclaimer">
          <b>Not:</b> Kupon sonucu bütün seçimler gerçekleşirse <b>başarılı</b>, en az biri
          gerçekleşmezse <b>başarısız</b> olur. Maç iptal/ertelenirse veya korner-ilk yarı verisi
          alınamazsa o seçim <b>iptal</b> sayılır ve başarısız olarak işaretlenmez. Bekleyen kuponlar
          başarı yüzdesine dahil edilmez. Son maç saati: {formatKickoffShort(feed.generatedAt)}.
        </p>
      </main>

      <BottomNav />
    </div>
  );
}
