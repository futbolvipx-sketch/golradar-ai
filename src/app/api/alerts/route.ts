import { NextResponse } from "next/server";

import { GOAL_SIGNAL_THRESHOLD, getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Bildirim ucu: gol sinyali %75 ve üzeri olan maçları döner.
 * Tarayıcıdaki bildirim düğmesi bu adresi düzenli aralıklarla yoklar.
 */
export async function GET() {
  const feed = await getTodayFeed();
  // Canlı sinyal yok: yalnızca bugünün maç önü 1.5 / 2.5 üst önerileri (%75+)
  const matches = feed.matches
    .filter(
      (match) =>
        match.state === "pre" && match.goalRec !== null && match.goalRec.probability >= GOAL_SIGNAL_THRESHOLD,
    )
    .sort((a, b) => (b.goalRec?.probability ?? 0) - (a.goalRec?.probability ?? 0));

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
        label: match.goalRec?.label ?? "",
        probability: match.goalRec?.probability ?? 0,
        minute: match.minute,
        state: match.state,
        kickoff: match.kickoff,
      })),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
