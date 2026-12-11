import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { Crest } from "@/components/Crest";
import { MarketPills } from "@/components/MarketPills";
import { TopBar } from "@/components/TopBar";
import { cornerBoard, getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Korner",
  description: "Sadece üst korner hatları: en güvenilir korner üst önerileri.",
};

export default async function CornerPage() {
  const feed = await getTodayFeed();
  const board = cornerBoard(feed.matches).filter((match) => match.cornerPick !== null);
  const liveCount = board.filter((m) => m.state === "in").length;

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Korner Üst</h1>
          <p className="page-sub">
            {board.length} maç · {liveCount} canlı · sadece üst hatlar
          </p>
        </div>
      </div>

      <main className="screen">
        <MarketPills active="korner" />

        {board.length === 0 ? (
          <div className="empty">
            <h3>Korner sinyali yok</h3>
            <p>Bugün fikstür görünmüyor.</p>
          </div>
        ) : (
          <div className="stack">
            {board.map((match, index) => {
              const live = match.state === "in";
              const actual =
                match.corners.home !== null && match.corners.away !== null
                  ? match.corners.home + match.corners.away
                  : null;

              return (
                <Link className="pick-row" key={match.id} href={`/mac/${match.id}`}>
                  <span className="rank-badge" style={{ fontSize: "0.68rem" }}>
                    {index + 1}
                  </span>
                  <span className="pick-main">
                    <span className="pick-title">
                      <Crest logo={match.home.logo} abbreviation={match.home.abbreviation} name={match.home.name} />{" "}
                      {match.home.shortName} - {match.away.shortName}{" "}
                      <Crest logo={match.away.logo} abbreviation={match.away.abbreviation} name={match.away.name} />
                    </span>
                    <span className="pick-sub">
                      {live ? (
                        <>
                          <span style={{ color: "var(--red)", fontWeight: 700 }}>{match.minute}&apos;</span>
                          <span className="sep">·</span>
                          {match.corners.home}-{match.corners.away} korner
                        </>
                      ) : (
                        <>
                          {formatKickoffShort(match.kickoff)}
                          <span className="sep">·</span>
                          {match.league.flag} {match.league.shortName}
                          <span className="sep">·</span>
                          beklenti {match.cornerEstimate.toFixed(1)}
                        </>
                      )}
                    </span>
                  </span>
                  <span className="pick-right">
                    <span className="pick-prob">
                      {Math.round((match.cornerPick?.probability ?? 0) * 100)}%
                    </span>
                    <span className="pick-conf">{match.cornerPick?.label}</span>
                  </span>
                </Link>
              );
            })}
          </div>
        )}

        <section className="section">
          <div className="panel">
            <h2 className="panel-title">Korner üst hatları nasıl hesaplanıyor?</h2>
            <p className="insight">
              Beklenen korner (lig ortalaması + hücum/savunma katsayıları) bir Poisson ortalaması
              olarak alınır; 7.5–11.5 üst hatları için olasılık üretilir. Canlı maçta gerçek korner
              sayısı eklenip kalan dakikaya göre projeksiyon yapılır. Yalnızca <b>üst</b> hatlar
              önerilir.
            </p>
          </div>
        </section>
      </main>

      <p className="disclaimer">
        <b>Uyarı.</b> Korner olasılıkları model tahminidir; kesin değildir.
      </p>

      <BottomNav />
    </div>
  );
}
