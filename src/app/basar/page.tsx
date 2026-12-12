import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, pickBoard } from "@/lib/feed";
import type { AnalyzedMatch } from "@/lib/types";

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

interface LineGrade {
  picks: number;
  hits: number;
  rate: number | null;
}

/** Bitmiş maçlarda modelin kendi önerisini gerçek skorla notlar */
function gradeLine(matches: AnalyzedMatch[], line: 1.5 | 2.5, threshold: number): LineGrade {
  let picks = 0;
  let hits = 0;
  for (const match of matches) {
    const probability =
      line === 1.5 ? match.goalProb.over15 : match.goalProb.over25;
    if (probability < threshold) continue;
    picks += 1;
    const total = match.home.score + match.away.score;
    if (total > line) hits += 1;
  }
  return { picks, hits, rate: picks > 0 ? hits / picks : null };
}

export default async function SuccessPage() {
  const feed = await getTodayFeed();
  const board = pickBoard(feed.matches, feed.dateKey);
  const finished = feed.matches.filter((match) => match.state === "post");
  const grade15 = gradeLine(finished, 1.5, 0.75);
  const grade25 = gradeLine(finished, 2.5, 0.6);
  const verdictDecided = finished.filter((match) => {
    const home = match.home.score;
    const away = match.away.score;
    const actual = home > away ? "MS 1" : home === away ? "MS X" : "MS 2";
    return match.prediction.verdict === actual;
  }).length;
  const verdictRate = finished.length > 0 ? verdictDecided / finished.length : null;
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
          <SectionHeader title="Model karnesi" note={`${finished.length} bitmiş maç`} />
          <div className="karna">
            <div className="karna-card">
              <span>1.5 üst (%75+)</span>
              <b>{grade15.rate === null ? "—" : `%${Math.round(grade15.rate * 100)}`}</b>
              <em>
                {grade15.hits}/{grade15.picks} tuttu
              </em>
            </div>
            <div className="karna-card">
              <span>2.5 üst (%60+)</span>
              <b>{grade25.rate === null ? "—" : `%${Math.round(grade25.rate * 100)}`}</b>
              <em>
                {grade25.hits}/{grade25.picks} tuttu
              </em>
            </div>
            <div className="karna-card">
              <span>MS tahmini</span>
              <b>{verdictRate === null ? "—" : `%${Math.round(verdictRate * 100)}`}</b>
              <em>
                {verdictDecided}/{finished.length} doğru
              </em>
            </div>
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
