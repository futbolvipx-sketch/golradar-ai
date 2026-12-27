import { fetchSportmonksFixture, mapSportmonksFixture, mapSportmonksSummary } from "./sportmonks";
import { verifiedFirstHalfCorners, type RawSummary, type RecentMatchRef } from "./espn";

/* ==========================================================================
   TAKIM BAZLI İLK YARI ve EV/DEPLASMAN KORNER VERİSİ
   ESPN skorboard'u ilk yarı gollerini ya da kornerleri vermiyor; bu bilgi
   maç özetlerinden çıkarılır. Bu modül, takımın son maçlarını çekip sayar:
     · İlk yarıda atılan/yenilen gol (keyEvents, ≤45')
     · Maç kornerleri (boxscore wonCorners), ev ve deplasman ayrı
     · İlk yarı kornerleri (commentary play-by-play), yalnız final toplamlarıyla doğrulanırsa
   Hepsi gerçek maç verisidir; örneklem yetmezse null döner ve model kendi
   tabanına düşer (uydurma yok).
   ========================================================================== */

const ESPN_BASE = "https://site.api.espn.com/apis/site/v2/sports/soccer";
const SAMPLE_TTL_SECONDS = 6 * 60 * 60;
const SAMPLE_CACHE_MAX = 800;
/** ESPN takım takviminden takım başına incelenecek en fazla son maç sayısı */
export const SAMPLE_LIMIT = 10;
/** Son 10 maç içinde en az 5 geçerli örnek olmadan 1Y ortalamasıyla seçim yapma. */
const MIN_SAMPLES = 5;

interface RawSummaryLike {
  header?: {
    competitions?: {
      competitors?: { homeAway?: string; team?: { id?: string } }[];
    }[];
  };
  keyEvents?: {
    clock?: { displayValue?: string };
    type?: { text?: string };
    scoringPlay?: boolean;
    period?: { number?: number };
    team?: { id?: string };
  }[];
  commentary?: {
    play?: {
      type?: { text?: string; type?: string };
      period?: { number?: number };
      team?: { id?: string; displayName?: string };
    };
  }[];
  boxscore?: {
    teams?: {
      team?: { id?: string; displayName?: string };
      statistics?: { name?: string; displayValue?: string }[];
    }[];
  };
}

export interface MatchSample {
  homeId: string;
  awayId: string;
  /** takım kimliği → ilk yarıda attığı gol */
  firstHalfGoals: Record<string, number>;
  /** takım kimliği → maç boyunca kazandığı korner (veri yoksa null) */
  corners: Record<string, number | null>;
  /** İlk yarı kornerleri; yalnız tam play-by-play ile doğrulanırsa sayısal */
  firstHalfCorners: Record<string, number | null>;
}

interface RawScheduleEvent {
  id?: string;
  date?: string;
  competitions?: {
    status?: { type?: { state?: string; completed?: boolean; detail?: string; shortDetail?: string } };
    competitors?: {
      homeAway?: string;
      team?: { id?: string };
      score?: { displayValue?: string } | string;
    }[];
  }[];
}

interface RawSchedule {
  events?: RawScheduleEvent[];
}

const sampleCache = new Map<string, { at: number; value: MatchSample | null }>();
const scheduleCache = new Map<string, { at: number; value: RawScheduleEvent[] }>();
const scheduleInFlight = new Map<string, Promise<RawScheduleEvent[]>>();
const sampleInFlight = new Map<string, Promise<MatchSample | null>>();
const providerWaiters: Array<() => void> = [];
let activeProviderFetches = 0;
const MAX_PARALLEL_PROVIDER_FETCHES = 8;

async function withProviderFetchSlot<T>(run: () => Promise<T>): Promise<T> {
  if (activeProviderFetches >= MAX_PARALLEL_PROVIDER_FETCHES) {
    await new Promise<void>((resolve) => providerWaiters.push(resolve));
  }
  activeProviderFetches += 1;
  try {
    return await run();
  } finally {
    activeProviderFetches -= 1;
    providerWaiters.shift()?.();
  }
}

function scoreText(value: { displayValue?: string } | string | undefined): string {
  return typeof value === "string" ? value : value?.displayValue ?? "";
}

function isCompletedLeagueMatch(event: RawScheduleEvent): boolean {
  const competition = event.competitions?.[0];
  const status = competition?.status?.type;
  const detail = `${status?.detail ?? ""} ${status?.shortDetail ?? ""}`;
  const kickoff = Date.parse(event.date ?? "");
  const competitors = competition?.competitors ?? [];
  return Boolean(
    event.id && Number.isFinite(kickoff) && kickoff <= Date.now() &&
    status?.state === "post" && status.completed === true &&
    !/cancel|postpon|abandon|suspend/i.test(detail) &&
    competitors.length >= 2 && competitors.every((item) => /^\d+$/.test(scoreText(item.score))),
  );
}

async function fetchTeamSchedule(leagueSlug: string, teamId: string, seasonYear: number): Promise<RawScheduleEvent[]> {
  if (leagueSlug.startsWith("sm.") || leagueSlug.startsWith("af.")) return [];
  const key = `${leagueSlug}:${teamId}:${seasonYear}`;
  const cached = scheduleCache.get(key);
  if (cached && Date.now() - cached.at < SAMPLE_TTL_SECONDS * 1000) return cached.value;
  const pending = scheduleInFlight.get(key);
  if (pending) return pending;

  const request = withProviderFetchSlot(async () => {
    const urlPath = `/apis/site/v2/sports/soccer/${encodeURIComponent(leagueSlug)}/teams/${encodeURIComponent(teamId)}/schedule?season=${seasonYear}`;
    for (const host of ["site.web.api.espn.com", "site.api.espn.com"]) {
      try {
        const response = await fetch(`https://${host}${urlPath}`, {
          headers: {
            accept: "application/json, text/plain, */*",
            "accept-language": "tr-TR,tr;q=0.9,en;q=0.8",
            "user-agent": "Mozilla/5.0 (compatible; PolatTips/1.0)",
            referer: "https://www.espn.com/",
          },
          next: { revalidate: SAMPLE_TTL_SECONDS },
          signal: AbortSignal.timeout(7_000),
        });
        if (!response.ok) continue;
        const data = (await response.json()) as RawSchedule;
        return data.events ?? [];
      } catch {
        // Try ESPN's alternate public host below.
      }
    }
    return [];
  });
  scheduleInFlight.set(key, request);
  try {
    const events = await request;
    scheduleCache.set(key, { at: Date.now(), value: events });
    return events;
  } finally {
    scheduleInFlight.delete(key);
  }
}

/**
 * ESPN takım takviminden ilgili sahadaki son lig maçlarını alır. Gerekirse
 * önceki sezonlara da gider; sağlayıcı takvimi yoksa summary'nin gerçek
 * referanslarını aynı saha filtresiyle kullanır.
 */
async function recentTeamRefs(
  leagueSlug: string,
  teamId: string,
  seasonYear: number,
  fallback: RecentMatchRef[],
  venue: "home" | "away",
  limit: number,
): Promise<RecentMatchRef[]> {
  const seasons = [seasonYear, seasonYear - 1, seasonYear - 2];
  const schedules = await Promise.all(seasons.map((year) => fetchTeamSchedule(leagueSlug, teamId, year)));
  const scheduled = schedules
    .flat()
    .filter(isCompletedLeagueMatch)
    .sort((a, b) => Date.parse(b.date ?? "") - Date.parse(a.date ?? ""))
    .flatMap((event) => {
      const competitors = event.competitions?.[0]?.competitors ?? [];
      const own = competitors.find((item) => String(item.team?.id ?? "") === teamId);
      if (!own?.homeAway || own.homeAway !== venue || !event.id) return [];
      return [{ id: event.id, atHome: own.homeAway === "home" }];
    });
  const venueFallback = fallback.filter((ref) => ref.atHome === (venue === "home"));
  return [...new Map([...scheduled, ...venueFallback].map((ref) => [ref.id, ref])).values()].slice(0, limit);
}

/** Örneklenen maçlarda gerçekleşen toplam korner (global taban için) */
const cornerObservations: number[] = [];
const MAX_CORNER_OBSERVATIONS = 400;

/** Son örneklenen maçların ortalama toplam korner sayısı (yoksa null) */
export function globalCornerMean(): { value: number; n: number } | null {
  if (cornerObservations.length < 12) return null;
  const total = cornerObservations.reduce((sum, value) => sum + value, 0);
  return { value: total / cornerObservations.length, n: cornerObservations.length };
}

function minuteOf(clock: string | undefined): number | null {
  const base = Number.parseInt((clock ?? "").split("+")[0]?.replace(/[^0-9]/g, "") || "", 10);
  return Number.isFinite(base) ? base : null;
}

async function fetchSampleUnqueued(eventId: string): Promise<MatchSample | null> {
  const cached = sampleCache.get(eventId);
  if (cached && Date.now() - cached.at < SAMPLE_TTL_SECONDS * 1000) return cached.value;

  let value: MatchSample | null = null;
  try {
    if (eventId.startsWith("sm:")) {
      const fixture = await fetchSportmonksFixture(eventId.slice(3), SAMPLE_TTL_SECONDS);
      const event = fixture ? mapSportmonksFixture(fixture) : null;
      if (fixture && event) {
        const summary = await mapSportmonksSummary(fixture, event);
        const homeId = summary.teamIds.home ?? "";
        const awayId = summary.teamIds.away ?? "";
        if (homeId && awayId) {
          const firstHalfGoals: Record<string, number> = { [homeId]: 0, [awayId]: 0 };
          for (const item of summary.events) {
            if (!/goal/i.test(item.type)) continue;
            const minute = minuteOf(item.clock);
            const teamId = item.teamId ?? "";
            if (minute !== null && minute > 0 && minute <= 45 && teamId) firstHalfGoals[teamId] = (firstHalfGoals[teamId] ?? 0) + 1;
          }
          value = {
            homeId,
            awayId,
            firstHalfGoals,
            corners: { [homeId]: summary.homeStats.corners, [awayId]: summary.awayStats.corners },
            firstHalfCorners: { [homeId]: summary.firstHalfCorners?.home ?? null, [awayId]: summary.firstHalfCorners?.away ?? null },
          };
        }
      }
    } else {
    const response = await fetch(`${ESPN_BASE}/all/summary?event=${eventId}`, {
      next: { revalidate: SAMPLE_TTL_SECONDS },
    });
    if (response.ok) {
      const data = (await response.json()) as RawSummaryLike;
      const competitors = data.header?.competitions?.[0]?.competitors ?? [];
      const homeId = competitors.find((item) => item.homeAway === "home")?.team?.id ?? "";
      const awayId = competitors.find((item) => item.homeAway === "away")?.team?.id ?? "";
      if (homeId && awayId) {
        const firstHalfGoals: Record<string, number> = { [homeId]: 0, [awayId]: 0 };
        for (const event of data.keyEvents ?? []) {
          const type = event.type?.text ?? "";
          const isGoal = event.scoringPlay === true || /goal/i.test(type);
          if (!isGoal) continue;
          const minute = minuteOf(event.clock?.displayValue);
          const period = event.period?.number;
          const inFirstHalf = period !== undefined ? period <= 1 : minute !== null && minute <= 45;
          if (!inFirstHalf) continue;
          const teamId = event.team?.id ? String(event.team.id) : "";
          if (!teamId) continue;
          firstHalfGoals[teamId] = (firstHalfGoals[teamId] ?? 0) + 1;
        }

        const corners: Record<string, number | null> = { [homeId]: null, [awayId]: null };
        for (const team of data.boxscore?.teams ?? []) {
          const teamId = team.team?.id ? String(team.team.id) : "";
          if (!teamId) continue;
          const raw = (team.statistics ?? []).find((stat) => stat.name === "wonCorners")?.displayValue;
          const parsed = raw === undefined || raw === "" ? Number.NaN : Number.parseFloat(raw);
          corners[teamId] = Number.isFinite(parsed) ? parsed : null;
        }

        const firstHalfCorners: Record<string, number | null> = { [homeId]: null, [awayId]: null };
        const verified = verifiedFirstHalfCorners(data as RawSummary);
        if (verified) {
          const [homeTeam, awayTeam] = data.boxscore?.teams ?? [];
          const homeTeamId = String(homeTeam?.team?.id ?? "");
          const awayTeamId = String(awayTeam?.team?.id ?? "");
          if (homeTeamId && awayTeamId) {
            firstHalfCorners[homeTeamId] = verified.home;
            firstHalfCorners[awayTeamId] = verified.away;
          }
        }

        const totals = Object.values(corners).filter((item): item is number => item !== null);
        if (totals.length === 2) {
          cornerObservations.push((totals[0] ?? 0) + (totals[1] ?? 0));
          if (cornerObservations.length > MAX_CORNER_OBSERVATIONS) cornerObservations.shift();
        }
        value = { homeId: String(homeId), awayId: String(awayId), firstHalfGoals, corners, firstHalfCorners };
      }
    }
    }
  } catch {
    value = null;
  }

  if (eventId.startsWith("sm:") && value) {
    const totals = Object.values(value.corners).filter((item): item is number => item !== null);
    if (totals.length === 2) {
      cornerObservations.push((totals[0] ?? 0) + (totals[1] ?? 0));
      if (cornerObservations.length > MAX_CORNER_OBSERVATIONS) cornerObservations.shift();
    }
  }

  if (sampleCache.size > SAMPLE_CACHE_MAX) sampleCache.clear();
  sampleCache.set(eventId, { at: Date.now(), value });
  return value;
}

async function fetchSample(eventId: string): Promise<MatchSample | null> {
  const cached = sampleCache.get(eventId);
  if (cached && Date.now() - cached.at < SAMPLE_TTL_SECONDS * 1000) return cached.value;
  const pending = sampleInFlight.get(eventId);
  if (pending) return pending;

  const request = withProviderFetchSlot(() => fetchSampleUnqueued(eventId));
  sampleInFlight.set(eventId, request);
  try {
    return await request;
  } finally {
    sampleInFlight.delete(eventId);
  }
}

export interface HeadToHeadEvidence {
  /** Son 5 tamamlanmış lig karşılaşmasından bulunan maç sayısı */
  games: number;
  scoreMatches: number;
  over25: number;
  btts: number;
  avgGoals: number | null;
  firstHalfMatches: number;
  firstHalfOver05: number;
  cornerMatches: number;
  avgTotalCorners: number | null;
  firstHalfCornerMatches: number;
  avgFirstHalfCorners: number | null;
}

const EMPTY_H2H: HeadToHeadEvidence = {
  games: 0, scoreMatches: 0, over25: 0, btts: 0, avgGoals: null,
  firstHalfMatches: 0, firstHalfOver05: 0, cornerMatches: 0, avgTotalCorners: null,
  firstHalfCornerMatches: 0, avgFirstHalfCorners: null,
};

/** Son 5 tamamlanmış lig maçının skor, ilk yarı golü ve doğrulanmış korner sinyalleri. */
export async function getHeadToHead(
  leagueSlug: string,
  homeId: string | null,
  awayId: string | null,
  seasonYear: number,
): Promise<HeadToHeadEvidence> {
  if (!homeId || !awayId || homeId === awayId) return { ...EMPTY_H2H };
  const seasons = [seasonYear, seasonYear - 1, seasonYear - 2];
  const schedules = await Promise.all(seasons.map((year) => fetchTeamSchedule(leagueSlug, homeId, year)));
  const events = [...new Map(schedules.flat()
    .filter(isCompletedLeagueMatch)
    .filter((event) => {
      const competitors = event.competitions?.[0]?.competitors ?? [];
      return competitors.some((item) => String(item.team?.id ?? "") === homeId) &&
        competitors.some((item) => String(item.team?.id ?? "") === awayId);
    })
    .sort((a, b) => Date.parse(b.date ?? "") - Date.parse(a.date ?? ""))
    .filter((event) => event.id)
    .map((event) => [event.id as string, event] as const)).values()]
    .slice(0, 5);
  const samples = await Promise.all(events.map((event) => fetchSample(event.id!)));

  let scoreMatches = 0;
  let over25 = 0;
  let btts = 0;
  let goalsTotal = 0;
  let firstHalfMatches = 0;
  let firstHalfOver05 = 0;
  let cornerMatches = 0;
  let totalCorners = 0;
  let firstHalfCornerMatches = 0;
  let totalFirstHalfCorners = 0;

  for (let i = 0; i < events.length; i += 1) {
    const event = events[i]!;
    const competitors = event.competitions?.[0]?.competitors ?? [];
    const homeScoreText = scoreText(competitors.find((item) => String(item.team?.id ?? "") === homeId)?.score);
    const awayScoreText = scoreText(competitors.find((item) => String(item.team?.id ?? "") === awayId)?.score);
    const homeScore = Number.parseInt(homeScoreText, 10);
    const awayScore = Number.parseInt(awayScoreText, 10);
    if (Number.isFinite(homeScore) && Number.isFinite(awayScore)) {
      scoreMatches += 1;
      goalsTotal += homeScore + awayScore;
      if (homeScore + awayScore > 2) over25 += 1;
      if (homeScore > 0 && awayScore > 0) btts += 1;
    }

    const sample = samples[i];
    if (!sample) continue;
    if (sample.firstHalfGoals[homeId] !== undefined && sample.firstHalfGoals[awayId] !== undefined) {
      firstHalfMatches += 1;
      if ((sample.firstHalfGoals[homeId] ?? 0) + (sample.firstHalfGoals[awayId] ?? 0) > 0) firstHalfOver05 += 1;
    }
    const homeCorners = sample.corners[homeId];
    const awayCorners = sample.corners[awayId];
    if (homeCorners !== null && homeCorners !== undefined && awayCorners !== null && awayCorners !== undefined) {
      cornerMatches += 1;
      totalCorners += homeCorners + awayCorners;
    }
    const homeFirstHalfCorners = sample.firstHalfCorners[homeId];
    const awayFirstHalfCorners = sample.firstHalfCorners[awayId];
    if (homeFirstHalfCorners !== null && homeFirstHalfCorners !== undefined && awayFirstHalfCorners !== null && awayFirstHalfCorners !== undefined) {
      firstHalfCornerMatches += 1;
      totalFirstHalfCorners += homeFirstHalfCorners + awayFirstHalfCorners;
    }
  }

  return {
    games: events.length,
    scoreMatches, over25, btts,
    avgGoals: scoreMatches > 0 ? goalsTotal / scoreMatches : null,
    firstHalfMatches, firstHalfOver05,
    cornerMatches,
    avgTotalCorners: cornerMatches > 0 ? totalCorners / cornerMatches : null,
    firstHalfCornerMatches,
    avgFirstHalfCorners: firstHalfCornerMatches > 0 ? totalFirstHalfCorners / firstHalfCornerMatches : null,
  };
}

export interface VenueFirstHalf {
  matches: number;
  goalsFor: number;
  goalsAgainst: number;
}

export interface VenueCorners {
  matches: number;
  won: number;
  conceded: number;
}

export interface TeamSplits {
  teamId: string;
  /** İlk yarı golleri (ev / deplasman ayrı) */
  firstHalf: { home: VenueFirstHalf; away: VenueFirstHalf };
  /** Kornerler (ev / deplasman ayrı) */
  corners: { home: VenueCorners; away: VenueCorners };
  /** Doğrulanmış ilk yarı kornerleri (ev / deplasman ayrı) */
  firstHalfCorners: { home: VenueCorners; away: VenueCorners };
  /** Ev + deplasman toplamı (venue örneklemi yetmezse kullanılır) */
  firstHalfTotal: VenueFirstHalf;
  cornersTotal: VenueCorners;
  firstHalfCornersTotal: VenueCorners;
}

const EMPTY_VENUE_FH: VenueFirstHalf = { matches: 0, goalsFor: 0, goalsAgainst: 0 };
const EMPTY_VENUE_CORNERS: VenueCorners = { matches: 0, won: 0, conceded: 0 };

/**
 * Takımın ESPN sezon takvimindeki son 10 tamamlanmış maçından (sağlayıcı
 * döndürürse) ev/deplasman ayrık ilk yarı gol ve korner ortalamalarını çıkarır.
 * Takvim verisi alınamazsa gerçek summary referanslarına geri döner.
 */
export async function getTeamSplits(
  leagueSlug: string,
  teamId: string | null,
  refs: RecentMatchRef[],
  seasonYear: number,
  venue: "home" | "away",
  limit = SAMPLE_LIMIT,
): Promise<TeamSplits | null> {
  if (!teamId) return null;
  const picked = await recentTeamRefs(leagueSlug, teamId, seasonYear, refs, venue, limit);
  if (picked.length === 0) return null;
  const samples = await Promise.all(picked.map((ref) => fetchSample(ref.id)));

  const splits: TeamSplits = {
    teamId,
    firstHalf: { home: { ...EMPTY_VENUE_FH }, away: { ...EMPTY_VENUE_FH } },
    corners: { home: { ...EMPTY_VENUE_CORNERS }, away: { ...EMPTY_VENUE_CORNERS } },
    firstHalfCorners: { home: { ...EMPTY_VENUE_CORNERS }, away: { ...EMPTY_VENUE_CORNERS } },
    firstHalfTotal: { ...EMPTY_VENUE_FH },
    cornersTotal: { ...EMPTY_VENUE_CORNERS },
    firstHalfCornersTotal: { ...EMPTY_VENUE_CORNERS },
  };

  let used = 0;
  for (let i = 0; i < picked.length; i += 1) {
    const sample = samples[i];
    if (!sample) continue;
    const isHome = sample.homeId === teamId;
    const isAway = sample.awayId === teamId;
    if (!isHome && !isAway) continue;
    const opponentId = isHome ? sample.awayId : sample.homeId;
    used += 1;

    const venueFh = isHome ? splits.firstHalf.home : splits.firstHalf.away;
    if (sample.firstHalfGoals[teamId] !== undefined) {
      const goalsFor = sample.firstHalfGoals[teamId] ?? 0;
      const goalsAgainst = sample.firstHalfGoals[opponentId] ?? 0;
      venueFh.matches += 1;
      venueFh.goalsFor += goalsFor;
      venueFh.goalsAgainst += goalsAgainst;
      splits.firstHalfTotal.matches += 1;
      splits.firstHalfTotal.goalsFor += goalsFor;
      splits.firstHalfTotal.goalsAgainst += goalsAgainst;
    }

    const ownCorners = sample.corners[teamId];
    const oppCorners = sample.corners[opponentId];
    if (ownCorners !== null && ownCorners !== undefined) {
      const venueCorners = isHome ? splits.corners.home : splits.corners.away;
      venueCorners.matches += 1;
      venueCorners.won += ownCorners;
      venueCorners.conceded += oppCorners ?? 0;
      splits.cornersTotal.matches += 1;
      splits.cornersTotal.won += ownCorners;
      splits.cornersTotal.conceded += oppCorners ?? 0;
    }

    const ownFirstHalfCorners = sample.firstHalfCorners[teamId];
    const opponentFirstHalfCorners = sample.firstHalfCorners[opponentId];
    if (ownFirstHalfCorners !== null && ownFirstHalfCorners !== undefined && opponentFirstHalfCorners !== null && opponentFirstHalfCorners !== undefined) {
      const venueFirstHalfCorners = isHome ? splits.firstHalfCorners.home : splits.firstHalfCorners.away;
      venueFirstHalfCorners.matches += 1;
      venueFirstHalfCorners.won += ownFirstHalfCorners;
      venueFirstHalfCorners.conceded += opponentFirstHalfCorners;
      splits.firstHalfCornersTotal.matches += 1;
      splits.firstHalfCornersTotal.won += ownFirstHalfCorners;
      splits.firstHalfCornersTotal.conceded += opponentFirstHalfCorners;
    }
  }

  return used > 0 ? splits : null;
}

export interface FirstHalfTeamEstimate {
  /** Bu maç için ilk yarı gol beklentisi (λ) */
  lambda: number;
  /** Kullanılan en küçük örneklem */
  samples: number;
  /** Açıklama metni */
  note: string;
}

function fhFor(splits: TeamSplits, venue: "home" | "away"): VenueFirstHalf & { venueUsed: string } {
  const specific = splits.firstHalf[venue];
  if (specific.matches >= MIN_SAMPLES) return { ...specific, venueUsed: venue === "home" ? "ev" : "deplasman" };
  return { ...splits.firstHalfTotal, venueUsed: "tüm" };
}

/**
 * İki takımın gerçek ilk yarı verisinden bu maçın ilk yarı gol beklentisi.
 * Sahaya özel örneklem yetmezse takımın tüm maçları kullanılır; o da yoksa null.
 */
export function firstHalfTeamEstimate(
  home: TeamSplits | null,
  away: TeamSplits | null,
): FirstHalfTeamEstimate | null {
  if (!home || !away) return null;
  const homeAttack = fhFor(home, "home");
  const homeDefence = fhFor(home, "home");
  const awayAttack = fhFor(away, "away");
  const awayDefence = fhFor(away, "away");
  const samples = Math.min(homeAttack.matches, awayDefence.matches, awayAttack.matches, homeDefence.matches);
  if (samples < MIN_SAMPLES) return null;

  const homeRate =
    (homeAttack.goalsFor / homeAttack.matches + awayDefence.goalsAgainst / awayDefence.matches) / 2;
  const awayRate =
    (awayAttack.goalsFor / awayAttack.matches + homeDefence.goalsAgainst / homeDefence.matches) / 2;
  const lambda = Math.max(0.05, homeRate + awayRate);

  const note = `${samples} maçlık gerçek ilk yarı verisi (${homeAttack.venueUsed}/${
    awayAttack.venueUsed
  } ayrımı): ev sahibi maç başına ${(homeAttack.goalsFor / homeAttack.matches).toFixed(
    2,
  )}, deplasman ${(awayAttack.goalsFor / awayAttack.matches).toFixed(
    2,
  )} ilk yarı golü atıyor; yenilenler dahil ilk yarı beklentisi ${lambda.toFixed(2)}`;

  return { lambda, samples, note };
}

export interface CornerTeamEstimate {
  expected: number;
  samples: number;
  note: string;
}

function cornersFor(splits: TeamSplits, venue: "home" | "away"): VenueCorners & { venueUsed: string } {
  const specific = splits.corners[venue];
  if (specific.matches >= MIN_SAMPLES) return { ...specific, venueUsed: venue === "home" ? "ev" : "deplasman" };
  return { ...splits.cornersTotal, venueUsed: "tüm" };
}

/** İki takımın ev/deplasman korner ortalamalarından beklenen toplam korner. */
export function cornerTeamEstimate(
  home: TeamSplits | null,
  away: TeamSplits | null,
): CornerTeamEstimate | null {
  if (!home || !away) return null;
  const homeWon = cornersFor(home, "home");
  const homeConceded = cornersFor(home, "home");
  const awayWon = cornersFor(away, "away");
  const awayConceded = cornersFor(away, "away");
  const samples = Math.min(homeWon.matches, awayConceded.matches, awayWon.matches, homeConceded.matches);
  if (samples < MIN_SAMPLES) return null;

  const homePerMatch = homeWon.won / homeWon.matches;
  const awayPerMatch = awayWon.won / awayWon.matches;
  const homeExpected = (homePerMatch + awayConceded.conceded / awayConceded.matches) / 2;
  const awayExpected = (awayPerMatch + homeConceded.conceded / homeConceded.matches) / 2;
  const raw = Math.max(2, homeExpected + awayExpected);
  // Aşırı uçları dizginle: son örneklenen maçların gerçek korner ortalamasına %30 çek.
  const globalMean = globalCornerMean();
  const expected = globalMean ? raw * 0.7 + globalMean.value * 0.3 : raw;

  const note = `ev/deplasman korner (${samples} maç): ev sahibi maç başına ${homePerMatch.toFixed(
    1,
  )}, deplasman ${awayPerMatch.toFixed(1)} korner kazanıyor → beklenen toplam ${raw.toFixed(1)}${
    globalMean ? ` (son ${globalMean.n} maçın ortalaması ${globalMean.value.toFixed(1)} ile ${expected.toFixed(1)})` : ""
  }`;

  return { expected, samples, note };
}

export interface FirstHalfCornerEstimate {
  expected: number;
  samples: number;
  note: string;
}

function firstHalfCornersFor(splits: TeamSplits, venue: "home" | "away"): VenueCorners & { venueUsed: string } {
  const specific = splits.firstHalfCorners[venue];
  if (specific.matches >= MIN_SAMPLES) return { ...specific, venueUsed: venue === "home" ? "ev" : "deplasman" };
  return { ...splits.firstHalfCornersTotal, venueUsed: "tüm" };
}

/** Yalnız doğrulanmış geçmiş play-by-play verisinden ilk yarı korner beklentisi. */
export function firstHalfCornerEstimate(
  home: TeamSplits | null,
  away: TeamSplits | null,
): FirstHalfCornerEstimate | null {
  if (!home || !away) return null;
  const homeWon = firstHalfCornersFor(home, "home");
  const homeConceded = firstHalfCornersFor(home, "home");
  const awayWon = firstHalfCornersFor(away, "away");
  const awayConceded = firstHalfCornersFor(away, "away");
  const samples = Math.min(homeWon.matches, homeConceded.matches, awayWon.matches, awayConceded.matches);
  if (samples < MIN_SAMPLES) return null;

  const homeExpected = (homeWon.won / homeWon.matches + awayConceded.conceded / awayConceded.matches) / 2;
  const awayExpected = (awayWon.won / awayWon.matches + homeConceded.conceded / homeConceded.matches) / 2;
  const expected = Math.max(0, homeExpected + awayExpected);
  const note = `doğrulanmış ilk yarı kornerleri (${samples} maç; ${homeWon.venueUsed}/${awayWon.venueUsed} örneklemi) → beklenen ${expected.toFixed(1)}`;
  return { expected, samples, note };
}
