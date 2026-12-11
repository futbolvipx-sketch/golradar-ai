import { NextResponse } from "next/server";

import { getMatchById } from "@/lib/feed";

export const dynamic = "force-dynamic";

/** Tek maç analizi: /api/predict/<espn-event-id> */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const { match } = await getMatchById(id);

  if (!match) {
    return NextResponse.json({ ok: false, error: "Maç bulunamadı" }, { status: 404 });
  }

  return NextResponse.json(
    {
      ok: true,
      source: "espn",
      match: {
        id: match.id,
        league: match.league,
        kickoff: match.kickoff,
        state: match.state,
        minute: match.minute,
        score: { home: match.home.score, away: match.away.score },
        home: { id: match.home.id, name: match.home.name, form: match.home.form },
        away: { id: match.away.id, name: match.away.name, form: match.away.form },
        prediction: match.prediction,
        live: match.live,
        pick: match.pick,
        signal: match.signal,
        corners: { actual: match.corners, estimate: match.cornerEstimate },
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
