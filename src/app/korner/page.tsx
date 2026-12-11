import type { Metadata } from "next";
import Link from "next/link";

import { BottomNav } from "@/components/BottomNav";
import { Crest } from "@/components/Crest";
import { SectionHeader } from "@/components/SectionHeader";
import { TopBar } from "@/components/TopBar";
import { cornerBoard, getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Korner",
  description: "Günün korner beklentisi en yüksek maçları; canlı maçlarda gerçek korner sayıları.",
};

export default async function CornerPage() {
  const feed = await getTodayFeed();
  const board = cornerBoard(feed.matches).slice(0, 14);
  const liveCount = board.filter((m) => m.state === "in").length;

  return (
    <div className="app">
      <TopBar liveCount={feed.stats.live} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Korner Radarı</h1>
          <p className="page-sub">
            {board.length} maç · {liveCount} canlı · beklenti hücum/savunma katsayılarından
          </p>
        </div>
      </div>

      <main className="screen">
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
                    <Crest
                      logo={match.home.logo}
                      abbreviation={match.home.abbreviation}
                      name={match.home.name}
                    />{" "}
                    {match.home.shortName} - {match.away.shortName}{" "}
                    <Crest
                      logo={match.away.logo}
                      abbreviation={match.away.abbreviation}
                      name={match.away.name}
                    />
                  </span>
                  <span className="pick-sub">
                    {live ? (
                      <>
                        <span style={{ color: "var(--red)", fontWeight: 700 }}>
                          {match.minute}&apos;
                        </span>
                        <span className="sep">·</span>
                        {match.corners.home}-{match.corners.away} korner (gerçek)
                      </>
                    ) : (
                      <>
                        {formatKickoffShort(match.kickoff)}
                        <span className="sep">·</span>
                        {match.league.flag} {match.league.shortName}
                      </>
                    )}
                  </span>
                </span>
                <span className="pick-right">
                  <span className="pick-prob">{match.cornerEstimate.toFixed(1)}</span>
                  <span className="pick-conf">
                    {live && actual !== null ? `Şu an ${actual}` : "Tahmini korner"}
                  </span>
                </span>
              </Link>
            );
          })}
        </div>

        <section className="section">
          <SectionHeader title="Korner beklentisi nasıl hesaplanıyor?" />
          <div className="panel">
            <p className="insight">
              Beklenen korner = lig ortalaması (8.6) + takımların hücum katsayısı etkisi + zayıf
              savunmaların baskı altında kalma düzeltmesi. Canlı maçlarda gerçek korner sayısı ESPN
              kutusundan alınır ve kalan dakikaya göre projeksiyon yapılır.
            </p>
          </div>
        </section>
      </main>

      <p className="disclaimer">
        <b>Uyarı.</b> Korner değerleri model tahminidir; resmi bahis verisi değildir. Canlı maçlardaki
        &quot;Şu an&quot; değerleri gerçek korner sayısıdır.
      </p>

      <BottomNav />
    </div>
  );
}
