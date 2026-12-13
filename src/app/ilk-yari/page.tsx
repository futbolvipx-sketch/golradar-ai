import type { Metadata } from "next";

import { BottomNav } from "@/components/BottomNav";
import { FirstHalfCard } from "@/components/FirstHalfCard";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { firstHalfBoard, getLockedBoards, getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "İY 1.5 Üst Gol",
  description: "İlk yarıda 1.5 üst gol (2+ gol) ihtimali en yüksek maç önü maçlar, sıralı ve gerekçeli.",
};

export default async function FirstHalfPage() {
  const feed = await getTodayFeed();
  const boards = await getLockedBoards();
  const lockedIds = new Set(boards.ht15.map((pick) => pick.match.id));
  const rows = firstHalfBoard(feed.matches, 20);
  const strong = rows.filter((row) => row.probability >= 0.5).length;

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">İY 1.5 Üst Gol</h1>
          <p className="page-sub">
            {feed.dateLabel} · ilk yarıda 2+ gol olasılığı, yüksekten aşağıya · ana sayfadaki ilk 3
            kilitli
          </p>
        </div>
      </div>

      <main className="screen">
        {rows.length === 0 ? (
          <div className="empty">
            <h3>Maç önü fikstür yok</h3>
            <p>Bugünün başlamamış maçı görünmüyor.</p>
          </div>
        ) : (
          <>
            <div className="mini-duo">
              <div className="mini-card">
                <span>en yüksek ihtimal</span>
                <b>{Math.round((rows[0]?.probability ?? 0) * 100)}%</b>
                <em>
                  {rows[0] ? `${rows[0].match.home.shortName} - ${rows[0].match.away.shortName}` : "—"}
                </em>
              </div>
              <div className="mini-card">
                <span>%50 ve üzeri</span>
                <b>{strong}</b>
                <em>{rows.length} maç önü içinde</em>
              </div>
            </div>

            <SectionHeader title="Sıralama" note={`${rows.length} maç`} />

            <div className="stack">
              {rows.map((row, index) => (
                <FirstHalfCard
                  key={row.match.id}
                  match={row.match}
                  rank={index + 1}
                  probability={row.probability}
                  lambda={row.lambda}
                  reasons={[
                    ...row.reasons,
                    lockedIds.has(row.match.id) ? "Ana sayfadaki kilitli 3'lüde yer alıyor." : "",
                  ].filter(Boolean)}
                  maxReasons={5}
                />
              ))}
            </div>
          </>
        )}
      </main>

      <p className="disclaimer">
        <b>Nasıl hesaplanıyor?</b> Harmanlanmış toplam gol beklentisi (xG; piyasa varsa model %68 /
        piyasa %32) alınır, gollerin yaklaşık %46&apos;sı ilk yarıda atıldığı için ilk yarı beklentisi
        λ/2 = λ × 0.46 olur. Ardından Poisson ile ilk yarıda <b>2 veya daha fazla gol</b> olasılığı
        hesaplanır: P = 1 − e^(−λ)(1 + λ). Yüzdeler olasılıktır, garanti değildir.
      </p>

      <BottomNav />
    </div>
  );
}
