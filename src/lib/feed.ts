import { analyzeEvent } from "./analysis";
import {
  LEAGUES,
  fetchLeagueEvents,
  fetchLeagueTable,
  fetchMatchSummary,
  istanbulDateKey,
  type EspnEvent,
  type LeagueTable,
  type MatchSummary,
} from "./espn";
import type { AnalyzedMatch, HeroStats, LeagueSummary, TodayFeed } from "./types";

const MAX_LIVE_SUMMARIES = 12;

function dateLabel(dateKey: string): string {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(4, 6));
  const day = Number(dateKey.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    day: "numeric",
    month: "long",
    year: "numeric",
    weekday: "long",
  }).format(date);
}

function sortMatches(matches: AnalyzedMatch[]): AnalyzedMatch[] {
  const rank = (m: AnalyzedMatch): number => (m.state === "in" ? 0 : m.state === "pre" ? 1 : 2);
  return [...matches].sort((a, b) => {
    if (rank(a) !== rank(b)) return rank(a) - rank(b);
    if (a.state === "in") return b.signal.score - a.signal.score;
    if (a.state === "pre") return Date.parse(a.kickoff) - Date.parse(b.kickoff);
    return Date.parse(b.kickoff) - Date.parse(a.kickoff);
  });
}

function isHit(match: AnalyzedMatch): boolean | null {
  if (match.state !== "post") return null;
  const home = match.home.score;
  const away = match.away.score;
  const actual = home > away ? "MS 1" : home === away ? "MS X" : "MS 2";
  return match.prediction.verdict === actual;
}

function buildStats(matches: AnalyzedMatch[]): HeroStats {
  const live = matches.filter((m) => m.state === "in");
  const upcoming = matches.filter((m) => m.state === "pre");
  const finished = matches.filter((m) => m.state === "post");

  const confidentPool = [...live, ...upcoming];
  const avgConfidence =
    confidentPool.length === 0
      ? 0
      : Math.round(confidentPool.reduce((acc, m) => acc + m.prediction.confidence, 0) / confidentPool.length);

  const decided = finished.map((m) => isHit(m)).filter((v): v is boolean => v !== null);
  const winners = decided.filter(Boolean).length;
  const hitRate = decided.length > 0 ? winners / decided.length : null;

  return {
    analyzed: matches.length,
    live: live.length,
    upcoming: upcoming.length,
    finished: finished.length,
    avgConfidence,
    hitRate,
    winners,
    pending: live.length + upcoming.length,
  };
}

function buildLeagueSummary(matches: AnalyzedMatch[]): LeagueSummary[] {
  const map = new Map<string, LeagueSummary>();
  for (const match of matches) {
    const existing = map.get(match.league.slug);
    if (existing) {
      existing.matches += 1;
      if (match.state === "in") existing.live += 1;
    } else {
      map.set(match.league.slug, {
        slug: match.league.slug,
        name: match.league.name,
        shortName: match.league.shortName,
        country: match.league.country,
        flag: match.league.flag,
        matches: 1,
        live: match.state === "in" ? 1 : 0,
      });
    }
  }
  return [...map.values()].sort((a, b) => b.matches - a.matches);
}

/**
 * Günün tüm maçları: 16 lig paralel taranır, her maç için model + sinyal üretilir.
 * Ağ çağrıları fetch cache'i üzerinden önbelleklenir (skor 120 sn, puan durumu 6 saat).
 */
export async function getTodayFeed(): Promise<TodayFeed> {
  const dateKey = istanbulDateKey();

  // ESPN'i boğmamak için ligleri 4'erli gruplar hâlinde tararız
  const CHUNK = 4;
  const tableByLeague = new Map<string, LeagueTable>();
  const rawEvents: { event: EspnEvent; table: LeagueTable }[] = [];

  for (let i = 0; i < LEAGUES.length; i += CHUNK) {
    const chunk = LEAGUES.slice(i, i + CHUNK);
    const results = await Promise.all(
      chunk.map(async (league) => {
        const [table, events] = await Promise.all([
          fetchLeagueTable(league),
          fetchLeagueEvents(league, dateKey),
        ]);
        return { league, table, events };
      }),
    );

    for (const { league, table, events } of results) {
      tableByLeague.set(league.slug, table);
      for (const event of events) rawEvents.push({ event, table });
    }
  }

  const liveEvents = rawEvents.filter(({ event }) => event.state === "in").slice(0, MAX_LIVE_SUMMARIES);
  const summaries = new Map<string, MatchSummary>();
  await Promise.all(
    liveEvents.map(async ({ event }) => {
      const summary = await fetchMatchSummary(event.league.slug, event.id);
      if (summary) summaries.set(event.id, summary);
    }),
  );

  const matches = sortMatches(
    rawEvents.map(({ event, table }) => analyzeEvent(event, table, summaries.get(event.id) ?? null)),
  );

  return {
    dateKey,
    dateLabel: dateLabel(dateKey),
    generatedAt: new Date().toISOString(),
    source: "espn",
    matches,
    leagues: buildLeagueSummary(matches),
    stats: buildStats(matches),
    degraded: matches.length === 0,
  };
}

export async function getMatchById(id: string): Promise<{ match: AnalyzedMatch | null; feed: TodayFeed }> {
  const feed = await getTodayFeed();
  return { match: feed.matches.find((item) => item.id === id) ?? null, feed };
}

/* ---------- seçiciler ---------- */

export function strongestSignals(matches: AnalyzedMatch[], limit = 5): AnalyzedMatch[] {
  const pool = matches.filter((m) => m.state === "in" || m.state === "pre");
  return [...pool].sort((a, b) => b.signal.score - a.signal.score).slice(0, limit);
}

export function liveMatches(matches: AnalyzedMatch[]): AnalyzedMatch[] {
  return matches.filter((m) => m.state === "in").sort((a, b) => b.signal.score - a.signal.score);
}

export function upcomingMatches(matches: AnalyzedMatch[]): AnalyzedMatch[] {
  return matches.filter((m) => m.state === "pre").sort((a, b) => Date.parse(a.kickoff) - Date.parse(b.kickoff));
}

export function finishedMatches(matches: AnalyzedMatch[]): AnalyzedMatch[] {
  return matches.filter((m) => m.state === "post").sort((a, b) => Date.parse(b.kickoff) - Date.parse(a.kickoff));
}

export function highConfidenceMatches(
  matches: AnalyzedMatch[],
  threshold = 72,
  minPickProbability = 0.55,
): AnalyzedMatch[] {
  return [...matches]
    .filter((m) => m.prediction.confidence >= threshold && m.pick.probability >= minPickProbability)
    .sort((a, b) => b.prediction.confidence - a.prediction.confidence);
}

export function cornerBoard(matches: AnalyzedMatch[]): AnalyzedMatch[] {
  return [...matches]
    .filter((m) => m.state !== "post")
    .sort((a, b) => b.cornerEstimate - a.cornerEstimate);
}
