import { NextResponse } from "next/server";

import { fetchLiveStats } from "@/lib/live";

export const dynamic = "force-dynamic";

/**
 * Kupon maçlarının canlı istatistikleri: skor, dakika, şut, isabetli şut, korner,
 * topla oynama ve ilk yarı golleri. İstemci 10 saniyede bir çağırır;
 * bu yüzden kaynak önbelleği kısa tutulur (4 sn) ki skor/dakika gerçekten tazelensin.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const entries = (url.searchParams.get("m") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  const items = await fetchLiveStats(entries, 4);
  return NextResponse.json(
    { ok: true, at: new Date().toISOString(), items },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
