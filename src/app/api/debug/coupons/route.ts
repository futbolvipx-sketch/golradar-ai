import { NextResponse } from "next/server";

import { COUPON_KIND_SELECTION, PERIODS, periodIndexOf } from "@/lib/coupons";
import { getTodayFeed } from "@/lib/feed";

export const dynamic = "force-dynamic";

/**
 * Teşhis ucu: bugünün maçlarını dönem / tür bazında model olasılıklarıyla listeler.
 * Kupon üretim eşiklerinin neden sağlanmadığını görmek için kullanılır.
 */
export async function GET() {
  const feed = await getTodayFeed();
  const pre = feed.matches.filter((match) => match.state === "pre");
  const rows = PERIODS.map((period) => {
    const matches = pre.filter((match) => periodIndexOf(match.kickoff) === period.index);
    const goal = matches
      .map((match) => ({
        id: match.id,
        name: `${match.home.shortName}-${match.away.shortName}`,
        prob: Math.round(match.goalProb.over25 * 100),
      }))
      .sort((a, b) => b.prob - a.prob)
      .slice(0, 5);
    const corner = matches
      .map((match) => ({
        id: match.id,
        name: `${match.home.shortName}-${match.away.shortName}`,
        prob: Math.round((match.cornerLines.find((line) => line.line === 8.5)?.probability ?? 0) * 100),
      }))
      .sort((a, b) => b.prob - a.prob)
      .slice(0, 5);
    return {
      period: period.label,
      matches: matches.length,
      kinds: {
        goal: { type: COUPON_KIND_SELECTION.goal, top: goal },
        corner: { type: COUPON_KIND_SELECTION.corner, top: corner },
      },
    };
  });
  return NextResponse.json({ ok: true, dateKey: feed.dateKey, preCount: pre.length, rows });
}
