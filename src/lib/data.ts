import { asc } from "drizzle-orm";

import { getDb, hasDatabase } from "@/db/client";
import { matches as matchesTable, teams as teamsTable } from "@/db/schema";
import { DEMO_FIXTURES, DEMO_TEAMS } from "./demo-data";
import { predictMatch, teamRadar, type TeamStrength } from "./model";
import type { LeaguePulse, MatchView, TeamView } from "./types";

const DAY = 24 * 60 * 60 * 1000;

function toTeamView(source: TeamStrength & {
  id: number;
  slug: string;
  shortName: string;
  league: string;
  accent: string;
}): TeamView {
  return {
    id: source.id,
    slug: source.slug,
    name: source.name,
    shortName: source.shortName,
    league: source.league,
    attack: source.attack,
    defense: source.defense,
    form: source.form,
    tempo: source.tempo,
    setPiece: source.setPiece,
    discipline: source.discipline,
    accent: source.accent,
    radar: teamRadar(source),
  };
}

function matchSlug(homeSlug: string, awaySlug: string, week: number): string {
  return `${homeSlug}-${awaySlug}-h${week}`;
}

function buildMatch(
  base: {
    id: number;
    league: string;
    week: number;
    kickoff: Date;
    venue: string;
    status: MatchView["status"];
    homeScore: number | null;
    awayScore: number | null;
  },
  home: TeamView,
  away: TeamView,
): MatchView {
  return {
    id: base.id,
    slug: matchSlug(home.slug, away.slug, base.week),
    league: base.league,
    week: base.week,
    kickoff: base.kickoff.toISOString(),
    venue: base.venue,
    status: base.status,
    homeScore: base.homeScore,
    awayScore: base.awayScore,
    home,
    away,
    prediction: predictMatch(home, away),
  };
}

/** Demo modu: DB yok. Zamanlar "şimdi"ye göre üretilir, panel hep güncel görünür. */
export function demoMatches(now: number = Date.now()): MatchView[] {
  const teams: TeamView[] = DEMO_TEAMS.map((team, index) =>
    toTeamView({ ...team, id: index + 1 }),
  );
  const bySlug = new Map<string, TeamView>(teams.map((team) => [team.slug, team]));

  return DEMO_FIXTURES.flatMap((fixture, index) => {
    const home = bySlug.get(fixture.homeSlug);
    const away = bySlug.get(fixture.awaySlug);
    if (!home || !away) return [];

    return [
      buildMatch(
        {
          id: index + 1,
          league: home.league,
          week: fixture.week,
          kickoff: new Date(now + fixture.offsetHours * 60 * 60 * 1000),
          venue: fixture.venue,
          status: fixture.status,
          homeScore: fixture.homeScore,
          awayScore: fixture.awayScore,
        },
        home,
        away,
      ),
    ];
  }).sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
}

export interface MatchFeed {
  matches: MatchView[];
  source: "db" | "demo";
  generatedAt: string;
}

/** Önce PostgreSQL, olmazsa demo veri seti. Hata kullanıcıya kırılma olarak yansımaz. */
export async function listMatches(): Promise<MatchFeed> {
  const generatedAt = new Date().toISOString();

  if (!hasDatabase()) {
    return { matches: demoMatches(), source: "demo", generatedAt };
  }

  try {
    const db = getDb();
    const teamRows = await db.select().from(teamsTable).orderBy(asc(teamsTable.id));
    const matchRows = await db
      .select()
      .from(matchesTable)
      .orderBy(asc(matchesTable.kickoff));

    if (teamRows.length === 0 || matchRows.length === 0) {
      return { matches: demoMatches(), source: "demo", generatedAt };
    }

    const teamsById = new Map<number, TeamView>(
      teamRows.map((row) => [
        row.id,
        toTeamView({
          id: row.id,
          slug: row.slug,
          name: row.name,
          shortName: row.shortName,
          league: row.league,
          accent: row.accent,
          attack: row.attack,
          defense: row.defense,
          form: row.form,
          tempo: row.tempo,
          setPiece: row.setPiece,
          discipline: row.discipline,
        }),
      ]),
    );

    const matches = matchRows.flatMap((row) => {
      const home = teamsById.get(row.homeTeamId);
      const away = teamsById.get(row.awayTeamId);
      if (!home || !away) return [];

      return [
        buildMatch(
          {
            id: row.id,
            league: row.league,
            week: row.week,
            kickoff: row.kickoff,
            venue: row.venue,
            status: row.status === "live" || row.status === "finished" ? row.status : "scheduled",
            homeScore: row.homeScore,
            awayScore: row.awayScore,
          },
          home,
          away,
        ),
      ];
    });

    return { matches, source: "db", generatedAt };
  } catch (error) {
    console.warn(
      "[golradar] DB'ye ulaşılamadı, demo veri setine düşülüyor:",
      error instanceof Error ? error.message : error,
    );
    return { matches: demoMatches(), source: "demo", generatedAt };
  }
}

export async function getMatchBySlug(slug: string): Promise<{
  match: MatchView | null;
  source: "db" | "demo";
}> {
  const feed = await listMatches();
  const match = feed.matches.find((item) => item.slug === slug) ?? null;
  return { match, source: feed.source };
}

/** Sıradaki maç (en yakın başlama) */
export function nextMatch(matches: MatchView[], now: number = Date.now()): MatchView | null {
  const upcoming = matches
    .filter((m) => m.status === "scheduled" && Date.parse(m.kickoff) >= now)
    .sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
  return upcoming[0] ?? null;
}

export function leaguePulse(matches: MatchView[]): LeaguePulse {
  const relevant = matches.filter((m) => m.status !== "finished");
  const pool = relevant.length > 0 ? relevant : matches;

  const avgConfidence =
    pool.length === 0
      ? 0
      : Math.round(pool.reduce((acc, m) => acc + m.prediction.confidence, 0) / pool.length);

  const best = [...pool].sort((a, b) => b.prediction.confidence - a.prediction.confidence)[0];

  const avgGoals =
    pool.length === 0
      ? 0
      : Math.round(
          (pool.reduce(
            (acc, m) => acc + m.prediction.xgHome + m.prediction.xgAway,
            0,
          ) /
            pool.length) *
            100,
        ) / 100;

  const bestProb = best
    ? Math.max(best.prediction.homeWin, best.prediction.draw, best.prediction.awayWin)
    : 0;

  return {
    matchCount: pool.length,
    avgGoals,
    avgConfidence,
    highConfidenceCount: pool.filter((m) => m.prediction.confidence >= 70).length,
    topPick: best
      ? {
          label: best.prediction.verdict,
          prob: bestProb,
          match: `${best.home.shortName} - ${best.away.shortName}`,
        }
      : null,
  };
}

export function kickoffLabel(iso: string, now: number = Date.now()): string {
  const diff = Date.parse(iso) - now;
  const absHours = Math.round(Math.abs(diff) / (60 * 60 * 1000));
  const formatter = new Intl.DateTimeFormat("tr-TR", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Istanbul",
  });
  const stamp = formatter.format(new Date(iso));

  if (diff > 0 && absHours < 24) return `${stamp} · ${absHours} sa sonra`;
  if (diff < 0 && Math.abs(diff) < DAY) return stamp;
  return stamp;
}

/** DB hazır mı? /api/health için basit yoklama */
export async function databaseStatus(): Promise<{
  configured: boolean;
  reachable: boolean;
  latencyMs: number | null;
}> {
  if (!hasDatabase()) return { configured: false, reachable: false, latencyMs: null };

  const started = Date.now();
  try {
    const db = getDb();
    await db.select({ id: teamsTable.id }).from(teamsTable).limit(1);
    return { configured: true, reachable: true, latencyMs: Date.now() - started };
  } catch {
    return { configured: true, reachable: false, latencyMs: Date.now() - started };
  }
}
