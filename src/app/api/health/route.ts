import { NextResponse } from "next/server";

import { getTodayFeed } from "@/lib/feed";
import { MODEL_VERSION } from "@/lib/model";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Render health check: uygulama ayakta olduğu sürece 200.
 * Veri kaynağı durumu gövdede raporlanır.
 */
export async function GET() {
  const started = Date.now();
  const feed = await getTodayFeed();

  return NextResponse.json(
    {
      status: "ok",
      model: MODEL_VERSION,
      source: "espn",
      mode: feed.degraded ? "degraded" : "live",
      date: feed.dateKey,
      matches: feed.stats.analyzed,
      live: feed.stats.live,
      latencyMs: Date.now() - started,
      uptimeSeconds: Math.round(process.uptime()),
      timestamp: new Date().toISOString(),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
