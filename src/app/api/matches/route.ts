import { NextResponse } from "next/server";

import { getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/** Günün tüm maçları + model çıktıları (JSON) */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const state = url.searchParams.get("state");
  const feed = await getTodayFeed();

  const matches = (state === "live" ? feed.matches.filter((m) => m.state === "in") : feed.matches).map(
    (match) => ({
      id: match.id,
      league: { slug: match.league.slug, name: match.league.name, country: match.league.country },
      kickoff: match.kickoff,
      state: match.state,
      minute: match.minute,
      status: match.statusDetail,
      venue: match.venue,
      score: { home: match.home.score, away: match.away.score },
      home: { id: match.home.id, name: match.home.name, short: match.home.shortName },
      away: { id: match.away.id, name: match.away.name, short: match.away.shortName },
      pick: match.pick,
      signal: match.signal,
      prediction: {
        modelVersion: match.prediction.modelVersion,
        xgHome: match.prediction.xgHome,
        xgAway: match.prediction.xgAway,
        homeWin: match.prediction.homeWin,
        draw: match.prediction.draw,
        awayWin: match.prediction.awayWin,
        over25: match.prediction.over25,
        btts: match.prediction.btts,
        confidence: match.prediction.confidence,
        verdict: match.prediction.verdict,
        topScoreline: match.prediction.topScoreline,
      },
      live: match.live,
      corners: {
        actual: match.corners,
        estimate: match.cornerEstimate,
        bestOver: match.cornerPick,
        overs: match.cornerLines,
      },
      goalSignal: match.goalSignal,
      goalRec: match.goalRec,
      goalProb: match.goalProb,
      firstHalf: match.firstHalf,
      reliability: match.reliability,
      goalScore: match.goalScore,
      cornerScore: match.cornerScore,
      odds: match.odds,
      teamStats: match.teamStats,
      marketEdge: match.marketEdge,
      markets: match.markets,
    }),
  );

  return NextResponse.json(
    {
      ok: true,
      source: feed.source,
      date: feed.dateKey,
      generatedAt: feed.generatedAt,
      stats: feed.stats,
      leagues: feed.leagues,
      count: matches.length,
      matches,
    },
    { headers: { "cache-control": "no-store" } },
  );
}
