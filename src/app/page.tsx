import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { FirstHalfCard } from "@/components/FirstHalfCard";
import { MarketSwitcher, type MarketPane } from "@/components/MarketSwitcher";
import { SectionHeader } from "@/components/SectionHeader";
import { SignalRow } from "@/components/SignalRow";
import { TopBar } from "@/components/TopBar";
import { TopPickCard } from "@/components/TopPickCard";
import { dailyBest, getLockedBoards, getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

function Empty({ title, note }: { title: string; note: string }) {
  return (
    <div className="empty">
      <h3>{title}</h3>
      <p>{note}</p>
    </div>
  );
}

export default async function HomePage() {
  const feed = await getTodayFeed();
  const boards = await getLockedBoards();
  const pre = feed.matches.filter((match) => match.state === "pre");
  const best = dailyBest(boards);

  const panes: MarketPane[] = [
    {
      key: "15",
      label: "1.5 ÜST",
      sub: `${boards.over15.length} maç`,
      icon: "⚽",
      content: (
        <div className="stack">
          {boards.over15.length === 0 ? (
            <Empty title="1.5 üst seçimi yok" note="Bugünün fikstüründe maç görünmüyor." />
          ) : (
            boards.over15.map((pick, index) => (
              <TopPickCard
                key={pick.match.id}
                match={pick.match}
                rank={index + 1}
                mode="gol"
                line={1.5}
                status={pick.status}
              />
            ))
          )}
        </div>
      ),
    },
    {
      key: "25",
      label: "2.5 ÜST",
      sub: `${boards.over25.length} maç`,
      icon: "⚽",
      content: (
        <div className="stack">
          {boards.over25.length === 0 ? (
            <Empty title="2.5 üst seçimi yok" note="Bugünün fikstüründe maç görünmüyor." />
          ) : (
            boards.over25.map((pick, index) => (
              <TopPickCard
                key={pick.match.id}
                match={pick.match}
                rank={index + 1}
                mode="gol"
                line={2.5}
                status={pick.status}
              />
            ))
          )}
        </div>
      ),
    },
    {
      key: "korner",
      label: "KORNER ÜST",
      sub: `${boards.corner.length} maç`,
      icon: "🚩",
      content: (
        <div className="stack">
          {boards.corner.length === 0 ? (
            <Empty title="Korner seçimi yok" note="Bugünün fikstüründe maç görünmüyor." />
          ) : (
            boards.corner.map((pick, index) => (
              <TopPickCard key={pick.match.id} match={pick.match} rank={index + 1} mode="korner" status={pick.status} />
            ))
          )}
        </div>
      ),
    },
    {
      key: "iy",
      label: "İY GOL",
      sub: `${boards.firstHalf.length} maç`,
      icon: "⏱",
      content: (
        <div className="stack">
          {boards.firstHalf.length === 0 ? (
            <Empty title="İlk yarı seçimi yok" note="Bugünün fikstüründe maç görünmüyor." />
          ) : (
            <>
              {boards.firstHalf.map((pick, index) => (
                <FirstHalfCard
                  key={pick.match.id}
                  match={pick.match}
                  rank={index + 1}
                  probability={pick.match.firstHalf.probability}
                  lambda={pick.match.firstHalf.lambda}
                  reasons={pick.reasons}
                  maxReasons={3}
                  status={pick.status}
                />
              ))}
              <Link className="more-link" href="/ilk-yari">
                Tüm ilk yarı sıralaması ve gerekçeler →
              </Link>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <main className="screen">
        {feed.degraded ? (
          <p className="banner">ESPN akışına şu an ulaşılamıyor. Bağlantı gelince liste otomatik dolar.</p>
        ) : null}

        <div className="conf-band">
          <span>
            {feed.dateLabel} · <b>{feed.stats.upcoming}</b> maç önü · günün bahisleri sabit
          </span>
        </div>

        {best.length > 0 ? (
          <section className="daily-best" aria-label="Günün en iyileri">
            <div className="db-head">
              <b>Günün en iyileri</b>
              <em>liste kilitli · {formatKickoffShort(boards.lockedAt)}</em>
            </div>
            <ul>
              {best.map((pick) => {
                const isCorner = pick === boards.corner[0];
                const isHalf = pick === boards.firstHalf[0];
                const is25 = pick === boards.over25[0];
                const label = isCorner ? "Korner üst" : isHalf ? "İY gol" : is25 ? "2.5 üst" : "1.5 üst";
                const value = isCorner
                  ? (pick.match.cornerPick?.probability ?? 0)
                  : isHalf
                    ? pick.match.firstHalf.probability
                    : is25
                      ? pick.match.goalProb.over25
                      : pick.match.goalProb.over15;
                return (
                  <li key={`${label}-${pick.match.id}`}>
                    <span className="db-label">{label}</span>
                    <span className="db-match">
                      {pick.match.home.shortName} - {pick.match.away.shortName}
                    </span>
                    <span className="db-value">{Math.round(value * 100)}%</span>
                  </li>
                );
              })}
            </ul>
          </section>
        ) : null}

        <MarketSwitcher panes={panes} />

        <p className="tabs-note">
          Her düğme ayrı hesap. Liste gün içinde <b>kilitli</b>: maç başlasa da bitse de aynı maçlar ve
          aynı yüzdeler görünür. Korner listesi, gol listelerindeki maçları tekrarlamaz.
        </p>

        <section className="section">
          <SectionHeader title="Bugünün programı" note={`${Math.min(pre.length, 16)} / ${pre.length} maç`} />
          <div className="stack">
            {pre.slice(0, 16).map((match) => (
              <SignalRow key={match.id} match={match} />
            ))}
          </div>
          <Link className="more-link" href="/guvenilir">
            Tüm maç önü listesi ve yüzdeler →
          </Link>
        </section>
      </main>

      <p className="disclaimer">
        <b>Nasıl hesaplanıyor?</b> Gol olasılığı Poisson modelinden gelir; DraftKings toplam gol
        beklentisi varsa model %68 / piyasa %32 oranında harmanlanır. Form, sezon örneklemi ve puan
        durumu katsayıları modele girer. Korner beklentisi takımların gerçek sezon korner
        kazanma/verme ortalaması + şut hacmi + model tabanından hesaplanır; hat olarak yüzdesi %80&apos;e
        en yakın üst hattı seçilir. İlk yarı gol olasılığı toplam gol beklentisinin %46&apos;lık ilk yarı
        payından Poisson ile üretilir. Yüzdeler olasılıktır, kesin sonuç garantisi değildir.
      </p>

      <BottomNav />
    </div>
  );
}
