import { fetchMatchSummary } from "./espn";

/* ==========================================================================
   Kupon maçlarının canlı istatistikleri (ESPN summary + keyEvents).
   Aynı fonksiyon hem sunucu render'ında hem /api/live ucunda kullanılır.
   ========================================================================== */

export interface LiveTeamLive {
  corners: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  possession: number | null;
}

export interface LiveStatsPayload {
  key: string;
  state: "pre" | "in" | "post";
  minute: number | null;
  clock: string;
  homeScore: number | null;
  awayScore: number | null;
  statusDetail: string;
  home: LiveTeamLive;
  away: LiveTeamLive;
  goals: number;
  firstHalfGoals: number;
}

function minuteOf(clock: string): number {
  const base = Number.parseInt(clock.split("+")[0]?.replace(/[^0-9]/g, "") || "0", 10);
  return Number.isFinite(base) ? base : 0;
}

/** "eng.1:401879207" biçimindeki anahtarlar için canlı veri toplar. */
export async function fetchLiveStats(entries: string[], revalidate = 15): Promise<LiveStatsPayload[]> {
  const items: LiveStatsPayload[] = [];

  await Promise.all(
    entries.slice(0, 12).map(async (entry) => {
      const [slug, id] = entry.split(":");
      if (!slug || !id) return;
      const summary = await fetchMatchSummary(slug, id, revalidate);
      if (!summary) return;
      const goalEvents = summary.events.filter((event) => /goal/i.test(event.type));
      const firstHalfGoals = goalEvents.filter((event) => {
        const minute = minuteOf(event.clock);
        return minute > 0 && minute <= 45;
      }).length;

      items.push({
        key: entry,
        state: summary.live?.state ?? "pre",
        minute: summary.live?.minute ?? null,
        clock: summary.live?.clock ?? "",
        homeScore: summary.live?.homeScore ?? null,
        awayScore: summary.live?.awayScore ?? null,
        statusDetail: summary.live?.statusDetail ?? "",
        home: summary.homeStats,
        away: summary.awayStats,
        goals: goalEvents.length,
        firstHalfGoals,
      });
    }),
  );

  return items.sort((a, b) => (a.key < b.key ? -1 : 1));
}

/** Canlı veriyi anahtara göre sözlüğe çevirir. */
export async function fetchLiveMap(entries: string[], revalidate = 15): Promise<Record<string, LiveStatsPayload>> {
  const list = await fetchLiveStats(entries, revalidate);
  const map: Record<string, LiveStatsPayload> = {};
  for (const item of list) map[item.key] = item;
  return map;
}
