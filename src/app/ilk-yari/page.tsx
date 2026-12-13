import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { Crest } from "@/components/Crest";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { firstHalfBoard, getLockedBoards, getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "İlk Yarı Gol",
  description:
    "Maç önü ilk yarıda gol olma ihtimali en yüksek maçlar, yüzdeye göre sıralı ve gerekçeleriyle.",
};

function tone(probability: number): "hot" | "warm" | "calm" {
  if (probability >= 0.78) return "hot";
  if (probability >= 0.68) return "warm";
  return "calm";
}

export default async function FirstHalfPage() {
  const feed = await getTodayFeed();
  const boards = await getLockedBoards();
  const lockedIds = new Set(boards.firstHalf.map((pick) => pick.match.id));
  const rows = firstHalfBoard(feed.matches, 20);
  const strong = rows.filter((row) => row.probability >= 0.75).length;

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">İlk Yarı Gol</h1>
          <p className="page-sub">
            {feed.dateLabel} · ilk yarıda en az 1 gol olasılığı; ana sayfadaki ilk 3 kilitli, bu
            sayfa güncel sıralama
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
                <span>%75 ve üzeri</span>
                <b>{strong}</b>
                <em>{rows.length} maç önü içinde</em>
              </div>
            </div>

            <SectionHeader title="Sıralama" note={`${rows.length} maç`} />

            <div className="stack">
              {rows.map((row, index) => {
                const match = row.match;
                const value = Math.round(row.probability * 100);
                return (
                  <article className={`fh-card is-${tone(row.probability)}`} key={match.id}>
                    <header className="fh-head">
                      <span className="pc-rank">{index + 1}</span>
                      <span className="fh-teams">
                        <span className="fh-title">
                          <Crest
                            logo={match.home.logo}
                            abbreviation={match.home.abbreviation}
                            name={match.home.name}
                            size="sm"
                          />
                          {match.home.shortName} - {match.away.shortName}
                          <Crest
                            logo={match.away.logo}
                            abbreviation={match.away.abbreviation}
                            name={match.away.name}
                            size="sm"
                          />
                        </span>
                        <span className="fh-sub">
                          {formatKickoffShort(match.kickoff)} · {match.league.flag}{" "}
                          {match.league.shortName}
                          {lockedIds.has(match.id) ? " · kilitli 3'lüde" : ""}
                        </span>
                      </span>
                      <span className="fh-pct">
                        <b>{value}%</b>
                        <em>İY gol</em>
                      </span>
                    </header>

                    <div className="fh-track" aria-hidden="true">
                      <i style={{ width: `${Math.max(4, Math.min(100, value))}%` }} />
                    </div>

                    <p className="fh-lambda">
                      İlk yarı gol beklentisi <b>{row.lambda.toFixed(2)}</b> · maç geneli 1.5 üst %
                      {Math.round(match.goalProb.over15 * 100)}
                    </p>

                    <ul className="fh-reasons">
                      {row.reasons.map((reason) => (
                        <li key={reason}>{reason}</li>
                      ))}
                    </ul>

                    <Link className="pc-link" href={`/mac/${match.id}`}>
                      Detaylı analiz →
                    </Link>
                  </article>
                );
              })}
            </div>
          </>
        )}
      </main>

      <p className="disclaimer">
        <b>Nasıl hesaplanıyor?</b> Modelin toplam gol beklentisi (xG) DraftKings toplam gol oranıyla
        harmanlanır; gollerin yaklaşık <b>%46</b>&apos;sı ilk yarıda atıldığı için ilk yarı beklentisi
        bu değerin %46&apos;sı alınarak bulunur. Ardından Poisson dağılımıyla &quot;ilk yarıda en az 1
        gol&quot; olasılığı hesaplanır. Yüzdeler olasılıktır, kesin sonuç garantisi değildir.
      </p>

      <BottomNav />
    </div>
  );
}
