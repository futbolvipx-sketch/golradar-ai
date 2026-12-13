import type { Metadata } from "next";

import { BottomNav } from "@/components/BottomNav";
import { PickFilter, type FilterRow } from "@/components/PickFilter";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, goalLineBoard } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maç Önü",
  description: "Bugünün tüm maç önü önerileri: 2.5 üst gol, korner üst hatları ve ilk yarı 1.5 üst yüzdeleriyle.",
};

export default async function PreMatchPage() {
  const feed = await getTodayFeed();
  const pre = feed.matches.filter((match) => match.state === "pre");

  const lineProb = (match: (typeof pre)[number], line: number): number =>
    match.cornerLines.find((item) => item.line === line)?.probability ?? 0;

  const rows: FilterRow[] = [...pre]
    .sort((a, b) => b.goalProb.over25 - a.goalProb.over25)
    .map((match) => ({
      id: match.id,
      title: `${match.home.shortName} - ${match.away.shortName}`,
      sub: `${match.league.flag} ${match.league.shortName}`,
      kickoff: formatKickoffShort(match.kickoff),
      over25: match.goalProb.over25,
      corner75: lineProb(match, 7.5),
      corner85: lineProb(match, 8.5),
      corner95: lineProb(match, 9.5),
      ht15: match.firstHalf.over15,
      confidence: match.prediction.confidence,
    }));

  const best25 = goalLineBoard(pre, 2.5, 1)[0];
  const bestHt = [...pre].sort((a, b) => b.firstHalf.over15 - a.firstHalf.over15)[0];

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Maç Önü</h1>
          <p className="page-sub">Bugünün başlamamış maçları · tüm yüzdeler tek listede</p>
        </div>
      </div>

      <main className="screen">
        {best25 && bestHt ? (
          <div className="mini-duo">
            <div className="mini-card">
              <span>2.5 üst · en yüksek</span>
              <b>{Math.round(best25.goalProb.over25 * 100)}%</b>
              <em>
                {best25.home.shortName} - {best25.away.shortName}
              </em>
            </div>
            <div className="mini-card">
              <span>İY 1.5 üst · en yüksek</span>
              <b>{Math.round(bestHt.firstHalf.over15 * 100)}%</b>
              <em>
                {bestHt.home.shortName} - {bestHt.away.shortName}
              </em>
            </div>
          </div>
        ) : null}

        <PickFilter rows={rows} />
      </main>

      <p className="disclaimer">
        Yüzdeler kalibre edilmiş olasılıklardır: Poisson modeli + DraftKings toplam gol beklentisi,
        form ve sezon verisi. Yüksek yüzde kesin sonuç anlamına gelmez; bahis kararları size aittir.
      </p>

      <BottomNav />
    </div>
  );
}
