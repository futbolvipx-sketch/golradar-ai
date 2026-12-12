import type { Metadata } from "next";

import { BottomNav } from "@/components/BottomNav";
import { FollowBoard, type FollowMatch, type FollowTeam } from "@/components/FollowBoard";
import { TopBar } from "@/components/TopBar";
import { getTodayFeed } from "@/lib/feed";
import { formatKickoffShort } from "@/lib/format";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Takip",
  description: "Takip ettiğin takımların günün maçları ve sinyalleri.",
};

export default async function FollowPage() {
  const feed = await getTodayFeed();

  const matches: FollowMatch[] = feed.matches.map((match) => ({
    id: match.id,
    homeId: match.home.id,
    awayId: match.away.id,
    homeName: match.home.shortName,
    awayName: match.away.shortName,
    pickLabel: match.pick.label,
    probability: match.pick.probability,
    confidence: match.prediction.confidence,
    time: match.state === "pre" ? formatKickoffShort(match.kickoff) : `${match.minute ?? 90}'`,
    league: `${match.league.flag} ${match.league.shortName}`,
    state: match.state,
    score: `${match.home.score}-${match.away.score}`,
  }));

  const teamMap = new Map<string, FollowTeam>();
  for (const match of feed.matches) {
    for (const team of [match.home, match.away]) {
      if (!teamMap.has(team.id)) {
        teamMap.set(team.id, {
          id: team.id,
          name: team.shortName,
          abbreviation: team.abbreviation,
          league: match.league.shortName,
        });
      }
    }
  }
  const teams = [...teamMap.values()].sort((a, b) => a.name.localeCompare(b.name, "tr"));

  return (
    <div className="app">
      <TopBar preCount={feed.stats.upcoming} />

      <div className="page-head">
        <div>
          <h1 className="page-title">Takip Listem</h1>
          <p className="page-sub">{teams.length} takım bugün sahada · takip cihazında saklanır</p>
        </div>
      </div>

      <main className="screen">
        <FollowBoard matches={matches} teams={teams} />
      </main>

      <p className="disclaimer">
        <b>Gizlilik.</b> Takip listen yalnızca bu cihazın tarayıcısında (localStorage) tutulur; sunucuya
        gönderilmez, hesap gerektirmez.
      </p>

      <BottomNav />
    </div>
  );
}
