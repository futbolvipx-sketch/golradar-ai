import { NextResponse } from "next/server";

import { getMatchBySlug } from "@/lib/data";

export const dynamic = "force-dynamic";

export async function GET(
  _request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params;
  const { match, source } = await getMatchBySlug(slug);

  if (!match) {
    return NextResponse.json({ ok: false, error: "Maç bulunamadı" }, { status: 404 });
  }

  return NextResponse.json(
    {
      ok: true,
      source,
      match: {
        slug: match.slug,
        kickoff: match.kickoff,
        home: match.home.name,
        away: match.away.name,
        prediction: match.prediction,
      },
    },
    { headers: { "cache-control": "no-store" } },
  );
}
