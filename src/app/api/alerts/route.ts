import { NextResponse } from "next/server";

import { GOAL_SIGNAL_THRESHOLD, getTodayFeed, goalSignalMatches } from "@/lib/feed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Bildirim ucu: gol sinyali %75 ve üzeri olan maçları döner.
 * Tarayıcıdaki bildirim düğmesi bu adresi düzenli aralıklarla yoklar.
 */
export async function GET() {
  const feed = await getTodayFeed();
  const matches = goalSignalMatches(feed.matches);

  return NextResponse.json(
    {
      threshold: GOAL_SIGNAL_THRESHOLD,
      count: matches.length,
      generatedAt: new Date().toISOString(),
      alerts: matches.slice(0, 15).map((match) => ({
        id: match.id,
        home: match.home.shortName,
        away: match.away.shortName,
        league: `${match.league.flag} ${match.league.shortName}`,
        label: match.goalSignal?.label ?? "",
        probability: match.goalSignal?.probability ?? 0,
        minute: match.minute,
        state: match.state,
        kickoff: match.kickoff,
      })),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
