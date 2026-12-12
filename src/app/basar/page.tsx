import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, pickBoard } from "@/lib/feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Başarı Takibi",
  description: "Günün önerilerinin gerçek sonuçlarla karşılaştırması ve isabet oranı.",
};

const OUTCOME_LABEL = {
  hit: { text: "Kazandı", cls: "is-hit" },
  miss: { text: "Kaybetti", cls: "is-miss" },
  pending: { text: "Bekliyor", cls: "is-pending" },
} as const;

export default async function SuccessPage() {
  const feed = await getTodayFeed();
  const board = pickBoard(feed.matches, feed.dateKey);
  const rateText = board.rate === null ? "—" : `%${(board.rate * 100).toFixed(0)}`;
  const decided = board.wins + board.losses;

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Başarı Takibi</h1>
          <p className="page-sub">{feed.dateLabel} · öneriler gerçek skorla notlanır</p>
        </div>
      </div>

      <main className="screen">
        <section className="score-hero">
          <span className="score-big">{rateText}</span>
          <span className="score-label">isabet oranı · {decided} sonuçlanan öneri</span>
          <div className="score-split">
            <span>
              <b className="is-hit">{board.wins}</b>
              Kazandı
            </span>
            <span>
              <b className="is-miss">{board.losses}</b>
              Kaybetti
            </span>
            <span>
              <b className="is-pending">{board.pending}</b>
              Bekliyor
            </span>
          </div>
        </section>

        <section className="section">
          <SectionHeader title="Öneri günlüğü" note={`${board.rows.length} kayıt`} />
          {board.rows.length === 0 ? (
            <div className="empty">
              <h3>Henüz kayıt yok</h3>
              <p>Bugünün önerileri maçlar başladıkça burada notlanır.</p>
              <Link className="cta cta-ghost" href="/">
                Günün maçları
              </Link>
            </div>
          ) : (
            <div className="stack">
              {board.rows.map((row) => {
                const outcome = OUTCOME_LABEL[row.outcome];
                return (
                  <Link className="result-row" key={row.key} href={`/mac/${row.matchId}`}>
                    <span className={`result-tag ${outcome.cls}`}>{outcome.text}</span>
                    <span className="pick-main">
                      <span className="pick-title">{row.title}</span>
                      <span className="pick-sub">
                        {row.pickLabel} · {row.league} · skor {row.score}
                      </span>
                    </span>
                    <span className="pick-right">
                      <span className="pick-prob">{Math.round(row.probability * 100)}%</span>
                      <span className="pick-conf">Güven {row.confidence}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          )}
        </section>

        <p className="disclaimer">
          <b>Not:</b> Öneriler her yenilemede gerçek skorla otomatik notlanır (MS 1/X/2, 1.5/2.5/3.5
          üst, 2.5 alt, KG). Korner önerileri maç sonunda doğrulanamadığı için notlanmaz. Kayıtlar
          sunucu belleğinde tutulur; sunucu yeniden başlarsa gün içi kayıt sıfırlanır.
        </p>
      </main>

      <BottomNav />
    </div>
  );
}
