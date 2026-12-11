import { NextResponse } from "next/server";

import { LEAGUES, fetchLeagueEvents, fetchLeagueTable, getEspnDiagnostics, istanbulDateKey } from "@/lib/espn";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const CANDIDATES: { name: string; url: string }[] = [
  { name: "site.api (mevcut)", url: "https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=20261211" },
  { name: "site.web.api", url: "https://site.web.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard?dates=20261211" },
  { name: "sports.core.api", url: "https://sports.core.api.espn.com/v2/sports/soccer/leagues/eng.1/events?dates=20261211" },
  { name: "cdn.espn.com", url: "https://cdn.espn.com/core/soccer/scoreboard?xhr=1&league=eng.1" },
  { name: "thesportsdb (ücretsiz)", url: "https://www.thesportsdb.com/api/v1/json/3/eventsday.php?d=2026-12-11&s=Soccer" },
  { name: "allorigins proxy", url: "https://api.allorigins.win/raw?url=https://site.api.espn.com/apis/site/v2/sports/soccer/eng.1/scoreboard%3Fdates%3D20261211" },
  { name: "football-data.org (anahtarsız)", url: "https://api.football-data.org/v4/matches" },
];

async function probe(name: string, url: string) {
  const started = Date.now();
  try {
    const response = await fetch(url, {
      headers: {
        accept: "application/json, text/plain, */*",
        "user-agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
      },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    const text = await response.text();
    return {
      name,
      status: response.status,
      bytes: text.length,
      ms: Date.now() - started,
      head: text.slice(0, 120).replace(/\s+/g, " "),
    };
  } catch (error) {
    return {
      name,
      status: null,
      bytes: 0,
      ms: Date.now() - started,
      head: error instanceof Error ? error.message.slice(0, 120) : "hata",
    };
  }
}

/**
 * Teşhis ucu: ESPN erişiminin bu ortamdan çalışıp çalışmadığını ve alternatif
 * veri kaynaklarının durumunu raporlar. Sır içermez.
 */
export async function GET(request: Request) {
  const url = new URL(request.url);
  const withProbe = url.searchParams.get("probe") === "1";

  if (withProbe) {
    const results = await Promise.all(CANDIDATES.map((candidate) => probe(candidate.name, candidate.url)));
    return NextResponse.json({ probes: results }, { headers: { "cache-control": "no-store" } });
  }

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
      diagnostics: getEspnDiagnostics().slice(0, 6),
    },
    { headers: { "cache-control": "no-store" } },
  );
}
