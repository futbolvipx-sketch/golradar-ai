import { NextResponse } from "next/server";

import { LEAGUES, fetchLeagueEvents, fetchLeagueTable, getEspnDiagnostics, istanbulDateKey } from "@/lib/espn";

export const dynamic = "force-dynamic";
export const revalidate = 0;

/**
 * Teşhis ucu: ESPN erişiminin bu ortamdan çalışıp çalışmadığını raporlar.
 * (Sır içermez; yalnızca HTTP durum kodları ve sayaçlar.)
 */
export async function GET() {
  const date = istanbulDateKey();
  const league = LEAGUES[0];
  const started = Date.now();

  const [events, table] = await Promise.all([
    league ? fetchLeagueEvents(league, date) : Promise.resolve([]),
    league ? fetchLeagueTable(league) : Promise.resolve(new Map()),
  ]);

  return NextResponse.json(
    {
      ok: events.length > 0,
      date,
      probeLeague: league?.slug,
      events: events.length,
      tableRows: table.size,
      sample: events.slice(0, 2).map((event) => ({
        id: event.id,
        name: `${event.home.team.name} - ${event.away.team.name}`,
        state: event.state,
      })),
      durationMs: Date.now() - started,
      diagnostics: getEspnDiagnostics().slice(0, 12),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
