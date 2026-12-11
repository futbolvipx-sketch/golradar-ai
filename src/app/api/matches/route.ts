import { NextResponse } from "next/server";

import { listMatches } from "@/lib/data";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const feed = await listMatches();

  return NextResponse.json(
    {
      ok: true,
      source: feed.source,
      generatedAt: feed.generatedAt,
      count: feed.matches.length,
      matches: feed.matches.map((match) => ({
        id: match.id,
        slug: match.slug,
        league: match.league,
        week: match.week,
        kickoff: match.kickoff,
        status: match.status,
        venue: match.venue,
        score:
          match.status === "scheduled"
            ? null
            : { home: match.homeScore, away: match.awayScore },
        home: { name: match.home.name, shortName: match.home.shortName },
        away: { name: match.away.name, shortName: match.away.shortName },
        prediction: match.prediction,
      })),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
