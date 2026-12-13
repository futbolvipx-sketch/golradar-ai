import { NextResponse } from "next/server";

import { fetchLiveStats } from "@/lib/live";

export const dynamic = "force-dynamic";

/**
 * Kupon maçlarının canlı istatistikleri: skor, dakika, şut, isabetli şut, korner,
 * topla oynama ve ilk yarı golleri. İstemci 20 saniyede bir çağırır.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const entries = (url.searchParams.get("m") ?? "")
    .split(",")
    .map((entry) => entry.trim())
    .filter(Boolean);

  const items = await fetchLiveStats(entries, 12);
  return NextResponse.json({ ok: true, at: new Date().toISOString(), items });
}
