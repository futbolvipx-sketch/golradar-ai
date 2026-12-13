import { NextResponse } from "next/server";

import { getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

/** Teşhis: kalan maç önü maçların tür bazlı olasılıkları (kupon eşikleriyle). */
export async function GET() {
  const feed = await getTodayFeed();
  const pre = feed.matches.filter((match) => match.state === "pre");
  const rows = pre
    .map((match) => ({
      name: `${match.home.shortName}-${match.away.shortName}`,
      kickoff: match.kickoff,
      over25: Math.round(match.goalProb.over25 * 100),
      corner85: Math.round((match.cornerLines.find((line) => line.line === 8.5)?.probability ?? 0) * 100),
      confidence: match.prediction.confidence,
    }))
    .sort((a, b) => b.over25 - a.over25);
  return NextResponse.json({
    ok: true,
    preCount: pre.length,
    over25Safe: rows.filter((row) => row.over25 >= 60).length,
    corner85Safe: rows.filter((row) => row.corner85 >= 60).length,
    top: rows.slice(0, 10),
  });
}
