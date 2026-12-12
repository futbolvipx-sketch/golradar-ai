import type { Metadata } from "next";

import { BottomNav } from "@/components/BottomNav";
import { PickFilter, type FilterRow } from "@/components/PickFilter";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed, goalLineBoard } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Maç Önü",
  description: "Bugünün tüm maç önü önerileri: 1.5 üst, 2.5 üst ve korner üst yüzdeleriyle.",
};

export default async function PreMatchPage() {
  const feed = await getTodayFeed();
  const pre = feed.matches.filter((match) => match.state === "pre");

  const rows: FilterRow[] = [...pre]
    .sort((a, b) => Math.max(b.goalProb.over15, b.goalProb.over25) - Math.max(a.goalProb.over15, a.goalProb.over25))
    .map((match) => ({
      id: match.id,
      title: `${match.home.shortName} - ${match.away.shortName}`,
      sub: `${match.league.flag} ${match.league.shortName}`,
      kickoff: formatKickoffShort(match.kickoff),
      over15: match.goalProb.over15,
      over25: match.goalProb.over25,
      corner: match.cornerPick?.probability ?? 0,
      cornerLabel: match.cornerPick?.label ?? "Korner",
      goalScore: match.goalScore,
      cornerScore: match.cornerScore,
      confidence: match.prediction.confidence,
    }));

  const best15 = goalLineBoard(pre, 1.5, 1)[0];
  const best25 = goalLineBoard(pre, 2.5, 1)[0];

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
        {best15 && best25 ? (
          <div className="mini-duo">
            <div className="mini-card">
              <span>1.5 üst · en yüksek</span>
              <b>{Math.round(best15.goalProb.over15 * 100)}%</b>
              <em>
                {best15.home.shortName} - {best15.away.shortName}
              </em>
            </div>
            <div className="mini-card">
              <span>2.5 üst · en yüksek</span>
              <b>{Math.round(best25.goalProb.over25 * 100)}%</b>
              <em>
                {best25.home.shortName} - {best25.away.shortName}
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
