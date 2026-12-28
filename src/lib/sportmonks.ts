import type { EspnCompetitor, EspnEvent, EspnLeague, LeagueTable, MatchSummary, TeamSeasonStats } from "./espn";

/** Sportmonks API v3 server-side adapter. Token is read only from env and sent in Authorization. */
const BASE = "https://api.sportmonks.com/v3/football";
const API_TIMEOUT_MS = 12_000;

export interface SportmonksEntity {
  id?: number | string;
  name?: string;
  short_name?: string;
  short_code?: string | null;
  image_path?: string | null;
  starting_at?: string | null;
  starting_at_timestamp?: number | null;
  result_info?: string | null;
  state_id?: number | null;
  league_id?: number | string | null;
  season_id?: number | string | null;
  participant_id?: number | string | null;
  position?: number | null;
  points?: number | null;
  meta?: { location?: string | null };
  state?: { id?: number; name?: string; short_name?: string } | null;
  league?: { id?: number | string; name?: string; short_name?: string; country?: { name?: string; image_path?: string } } | null;
  venue?: { name?: string; city_name?: string } | null;
  participants?: SportmonksEntity[];
  scores?: SportmonksScore[];
  statistics?: SportmonksStatistic[];
  events?: SportmonksEvent[];
  periods?: SportmonksPeriod[];
  details?: SportmonksStatistic[];
  participant?: SportmonksEntity | null;
  latest?: SportmonksEntity[];
}

export interface SportmonksScore {
  description?: string;
  score?: { goals?: number | null; participant?: string | null };
}

export interface SportmonksStatistic {
  participant_id?: number | string;
  location?: string;
  type?: { id?: number; name?: string; code?: string };
  data?: { value?: number | string | null };
  value?: number | string | { all?: { count?: number; average?: number }; home?: { count?: number; average?: number }; away?: { count?: number; average?: number } } | null;
  details?: SportmonksStatistic[];
}

export interface SportmonksEvent {
  id?: number | string;
  minute?: number | null;
  extra_minute?: number | null;
  period_id?: number | null;
  participant_id?: number | string | null;
  type?: { id?: number; name?: string; code?: string };
  subtype?: { name?: string } | null;
  info?: string | null;
  addition?: string | null;
  player_name?: string | null;
}

export interface SportmonksPeriod {
  id?: number;
  sort_order?: number;
  type?: { id?: number; name?: string; code?: string };
}

interface ApiResponse<T> {
  data?: T;
  pagination?: { has_more?: boolean; next_page?: string | null };
}

export function sportmonksConfigured(): boolean {
  return Boolean(process.env.SPORTMONKS_API_TOKEN?.trim());
}

export function sportmonksSlug(leagueId: string | number, seasonId: string | number): string {
  return `sm.${leagueId}.${seasonId}`;
}

export function parseSportmonksSlug(slug: string): { leagueId: string; seasonId: string } | null {
  const match = /^sm\.(\d+)\.(\d+)$/.exec(slug);
  return match ? { leagueId: match[1]!, seasonId: match[2]! } : null;
}

export function sportmonksDateKey(iso: string): string | null {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).format(date).replaceAll("-", "");
}

function previousDay(dateKey: string): string {
  const date = new Date(Date.UTC(Number(dateKey.slice(0, 4)), Number(dateKey.slice(4, 6)) - 1, Number(dateKey.slice(6, 8))));
  date.setUTCDate(date.getUTCDate() - 1);
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(date.getUTCDate()).padStart(2, "0")}`;
}
function isoDate(dateKey: string): string { return `${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}`; }

async function request<T>(path: string, params: Record<string, string>, revalidate: number): Promise<ApiResponse<T> | null> {
  const token = process.env.SPORTMONKS_API_TOKEN?.trim();
  if (!token) return null;
  const url = new URL(`${BASE}${path}`);
  for (const [key, value] of Object.entries(params)) url.searchParams.set(key, value);
  try {
    const response = await fetch(url, { headers: { accept: "application/json", Authorization: token }, next: { revalidate }, signal: AbortSignal.timeout(API_TIMEOUT_MS) });
    if (!response.ok) { console.warn(`[sportmonks] HTTP ${response.status} for ${path}`); return null; }
    return await response.json() as ApiResponse<T>;
  } catch (error) {
    const name = error instanceof Error ? error.name : "request error";
    console.warn(`[sportmonks] ${name} for ${path}`);
    return null;
  }
}

export async function fetchSportmonksFixture(fixtureId: string, revalidate = 30): Promise<SportmonksEntity | null> {
  const response = await request<SportmonksEntity>(`/fixtures/${encodeURIComponent(fixtureId)}`, { include: "participants;league.country;state;scores;venue;events;statistics.type;periods" }, revalidate);
  return response?.data && !Array.isArray(response.data) ? response.data : null;
}

async function fetchSportmonksDate(dateKey: string): Promise<SportmonksEntity[]> {
  const rows: SportmonksEntity[] = [];
  for (let page = 1; page <= 20; page += 1) {
    const response = await request<SportmonksEntity[]>(`/fixtures/date/${isoDate(dateKey)}`, {
      include: "participants;league.country;state;scores;venue;events;statistics.type;periods", per_page: "50", page: String(page),
    }, 120);
    if (!response) break;
    rows.push(...(Array.isArray(response.data) ? response.data : []));
    if (!response.pagination?.has_more) break;
  }
  return rows;
}

async function fetchSportmonksInplay(): Promise<SportmonksEntity[]> {
  const rows: SportmonksEntity[] = [];
  for (let page = 1; page <= 4; page += 1) {
    const response = await request<SportmonksEntity[]>("/livescores/inplay", { include: "participants;league.country;state;scores;venue;events;statistics.type;periods", per_page: "50", page: String(page) }, 15);
    if (!response) break;
    rows.push(...(Array.isArray(response.data) ? response.data : []));
    if (!response.pagination?.has_more) break;
  }
  return rows;
}

export async function fetchSportmonksFixtures(dateKey: string): Promise<SportmonksEntity[]> {
  if (!sportmonksConfigured()) return [];
  const [previous, current, live] = await Promise.all([fetchSportmonksDate(previousDay(dateKey)), fetchSportmonksDate(dateKey), fetchSportmonksInplay()]);
  const unique = new Map<string, SportmonksEntity>();
  for (const fixture of [...previous, ...current, ...live]) {
    const id = String(fixture.id ?? "");
    const date = fixture.starting_at ?? (fixture.starting_at_timestamp ? new Date(fixture.starting_at_timestamp * 1000).toISOString() : "");
    if (id && date && sportmonksDateKey(date) === dateKey) unique.set(id, fixture);
  }
  return [...unique.values()];
}

export async function fetchSportmonksStandings(seasonId: string): Promise<SportmonksEntity[]> {
  const response = await request<SportmonksEntity[]>(`/standings/seasons/${encodeURIComponent(seasonId)}`, { include: "participant;details;details.type", per_page: "100" }, 21_600);
  return Array.isArray(response?.data) ? response.data : [];
}

export async function fetchSportmonksTeamSeasonStats(teamId: string, seasonId: string): Promise<SportmonksStatistic[]> {
  const response = await request<SportmonksEntity>(`/teams/${encodeURIComponent(teamId)}`, { include: "statistics.details.type", filters: `teamStatisticSeasons:${seasonId}` }, 21_600);
  return (response?.data?.statistics ?? []).flatMap((stat) => stat.details ?? []);
}

const recentCache = new Map<string, { expires: number; refs: { id: string; atHome: boolean }[] }>();
export async function fetchSportmonksRecentRefs(teamId: string): Promise<{ id: string; atHome: boolean }[]> {
  const cached = recentCache.get(teamId);
  if (cached && cached.expires > Date.now()) return cached.refs;
  const response = await request<SportmonksEntity>(`/teams/${encodeURIComponent(teamId)}`, { include: "latest;latest.participants" }, 21_600);
  const refs = (response?.data?.latest ?? []).filter((fixture) => fixture.id != null).map((fixture) => ({
    id: `sm:${fixture.id}`,
    atHome: fixture.participants?.some((participant) => String(participant.id) === teamId && participant.meta?.location?.toLowerCase() === "home") ?? false,
  }));
  recentCache.set(teamId, { refs: refs.slice(0, 5), expires: Date.now() + 21_600_000 });
  return refs.slice(0, 5);
}

const countryFlags: Record<string, string> = { England: "🏴", Spain: "🇪🇸", Germany: "🇩🇪", Italy: "🇮🇹", France: "🇫🇷", Turkey: "🇹🇷", Türkiye: "🇹🇷", Netherlands: "🇳🇱", Portugal: "🇵🇹", Belgium: "🇧🇪", Scotland: "🏴", Brazil: "🇧🇷", "United States": "🇺🇸", Mexico: "🇲🇽", Argentina: "🇦🇷", Japan: "🇯🇵", "South Korea": "🇰🇷", India: "🇮🇳", World: "🌍", Europe: "🇪🇺" };
function countryFromLeague(league?: SportmonksEntity["league"]): { country: string; flag: string } {
  const country = league?.country?.name ?? "Dünya";
  return { country, flag: countryFlags[country] ?? "🌍" };
}

function makeLeague(fixture: SportmonksEntity): EspnLeague {
  const raw = fixture.league ?? {};
  const id = String(raw.id ?? fixture.league_id ?? "unknown");
  const season = String(fixture.season_id ?? "unknown");
  const place = countryFromLeague(raw);
  const name = raw.name ?? "Futbol";
  return { slug: sportmonksSlug(id, season), name, shortName: raw.short_name ?? name, ...place, tier: 2 };
}

function stateInfo(fixture: SportmonksEntity): { state: EspnEvent["state"]; detail: string; clock: string } {
  const text = `${fixture.state?.short_name ?? ""} ${fixture.state?.name ?? ""} ${fixture.result_info ?? ""}`.toLowerCase();
  if (/\b(live|inplay|in play|1h|2h|1st half|2nd half|half time|halftime|ht|extra time|penalt|break)\b/.test(text)) {
    const mins = fixture.events?.map((event) => (event.minute ?? 0) + (event.extra_minute ?? 0)) ?? [];
    const minute = Math.max(0, ...mins);
    return { state: "in", detail: fixture.state?.name ?? "Canlı", clock: minute ? `${minute}'` : "" };
  }
  if (/\b(finished|full time|ft|after extra time|ended|awarded|cancelled|postponed|abandoned)\b/.test(text)) {
    return { state: "post", detail: fixture.state?.name ?? "Tamamlandı", clock: "" };
  }
  return { state: "pre", detail: fixture.state?.name ?? "Başlamadı", clock: "" };
}

function scoreFor(fixture: SportmonksEntity, side: "home" | "away"): string {
  const row = fixture.scores?.find((score) => score.score?.participant?.toLowerCase() === side && /current|2nd half|fulltime|ft|1st half/i.test(score.description ?? ""))
    ?? fixture.scores?.find((score) => score.score?.participant?.toLowerCase() === side);
  const goals = row?.score?.goals;
  return Number.isFinite(goals) ? String(goals) : "0";
}

function mapParticipant(fixture: SportmonksEntity, side: "home" | "away"): EspnCompetitor {
  const participant = fixture.participants?.find((item) => item.meta?.location?.toLowerCase() === side) ?? fixture.participants?.[side === "home" ? 0 : 1];
  const id = String(participant?.id ?? "");
  const name = participant?.name ?? "Bilinmeyen";
  return { team: { id, name, shortName: participant?.short_name ?? name, abbreviation: participant?.short_code ?? name.slice(0, 3).toUpperCase(), logo: participant?.image_path ?? "", color: "#3ddc84" }, homeAway: side, score: scoreFor(fixture, side), form: "", winner: false };
}

export function mapSportmonksFixture(fixture: SportmonksEntity): EspnEvent | null {
  if (!fixture.id || !fixture.starting_at || !fixture.participants || fixture.participants.length < 2) return null;
  const status = stateInfo(fixture);
  return { id: `sm:${fixture.id}`, date: new Date(fixture.starting_at.replace(" ", "T") + (fixture.starting_at.endsWith("Z") ? "" : "Z")).toISOString(), state: status.state, statusDetail: status.detail, clock: status.clock, venue: fixture.venue?.name ?? "", broadcast: "", home: mapParticipant(fixture, "home"), away: mapParticipant(fixture, "away"), league: makeLeague(fixture) };
}

function norm(value?: string): string { return (value ?? "").toLowerCase().replace(/[^a-z0-9]/g, ""); }
function numericValue(stat?: SportmonksStatistic): number | null {
  if (!stat) return null;
  const raw = stat.data?.value ?? stat.value;
  if (typeof raw === "object" && raw !== null) {
    const value = raw.all?.count ?? raw.all?.average;
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  }
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}
function statValue(stats: SportmonksStatistic[] | undefined, sideId: string, terms: string[]): number | null {
  const stat = stats?.find((item) => String(item.participant_id) === sideId && terms.some((term) => norm(item.type?.name).includes(term) || norm(item.type?.code).includes(term)));
  return numericValue(stat);
}

export async function mapSportmonksSummary(fixture: SportmonksEntity, event: EspnEvent): Promise<MatchSummary> {
  const homeId = event.home.team.id;
  const awayId = event.away.team.id;
  const statsFor = (id: string) => ({ corners: statValue(fixture.statistics, id, ["corner"]), shots: statValue(fixture.statistics, id, ["shotstotal", "totalshots", "shots"]), shotsOnTarget: statValue(fixture.statistics, id, ["shotson target", "shotson target", "shotson"]), possession: statValue(fixture.statistics, id, ["possession"]) });
  const corners = fixture.events?.filter((item) => /corner/i.test(`${item.type?.name ?? ""} ${item.type?.code ?? ""}`)) ?? [];
  const cornerPeriod = (periodId?: number | null): "first" | "other" | null => {
    const period = fixture.periods?.find((item) => item.id === periodId);
    if (!period) return null;
    const label = norm(`${period.type?.name ?? ""} ${period.type?.code ?? ""}`);
    if (period.sort_order === 1 || /firsthalf|1sthalf/.test(label)) return "first";
    if (period.sort_order && period.sort_order > 1 || /secondhalf|2ndhalf|extratime|penalt/.test(label)) return "other";
    return null;
  };
  const sumCorners = (id: string) => corners.filter((item) => String(item.participant_id) === id).length;
  const homeCornerTotal = statsFor(homeId).corners;
  const awayCornerTotal = statsFor(awayId).corners;
  const allEventsMatchStats = homeCornerTotal !== null && awayCornerTotal !== null && sumCorners(homeId) === homeCornerTotal && sumCorners(awayId) === awayCornerTotal;
  const periodCoverageComplete = corners.every((item) => cornerPeriod(item.period_id) !== null);
  const firstHalfCorners = allEventsMatchStats && periodCoverageComplete
    ? { home: corners.filter((item) => String(item.participant_id) === homeId && cornerPeriod(item.period_id) === "first").length, away: corners.filter((item) => String(item.participant_id) === awayId && cornerPeriod(item.period_id) === "first").length }
    : null;
  const goalEvents = (fixture.events ?? []).filter((item) => /goal/i.test(`${item.type?.name ?? ""} ${item.type?.code ?? ""}`));
  const events: MatchSummary["events"] = (fixture.events ?? []).map((item) => ({ clock: `${item.minute ?? 0}${item.extra_minute ? `+${item.extra_minute}` : ""}`, type: item.type?.name ?? item.type?.code ?? "", text: [item.info, item.addition, item.player_name].filter(Boolean).join(" "), teamId: item.participant_id == null ? null : String(item.participant_id) }));
  const currentScore = (side: "home" | "away"): number | null => { const value = Number(scoreFor(fixture, side)); return Number.isFinite(value) ? value : null; };
  const status = stateInfo(fixture);
  const [homeRecent, awayRecent] = await Promise.all([fetchSportmonksRecentRefs(homeId), fetchSportmonksRecentRefs(awayId)]);
  return {
    homeStats: statsFor(homeId), awayStats: statsFor(awayId), firstHalfCorners,
    teamIds: { home: homeId, away: awayId }, recent: { home: homeRecent, away: awayRecent }, events,
    live: { state: status.state, minute: status.clock ? Number.parseInt(status.clock, 10) || null : null, clock: status.clock, homeScore: currentScore("home"), awayScore: currentScore("away"), statusDetail: status.detail },
    lastFive: { home: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, over25: 0, btts: 0, scores: [] }, away: { played: 0, wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0, over25: 0, btts: 0, scores: [] } },
  };
}

export async function fetchSportmonksSummary(event: EspnEvent, revalidate = 30): Promise<MatchSummary | null> {
  const fixture = await fetchSportmonksFixture(event.id.replace(/^sm:/, ""), revalidate);
  return fixture ? mapSportmonksSummary(fixture, event) : null;
}

export async function fetchSportmonksTable(leagueId: string, seasonId: string): Promise<LeagueTable> {
  const rows = await fetchSportmonksStandings(seasonId);
  const filtered = rows.filter((row) => String(row.league_id ?? "") === leagueId);
  const table: LeagueTable = new Map();
  for (const row of filtered) {
    const id = String(row.participant_id ?? row.participant?.id ?? "");
    if (!id) continue;
    const stats = row.details ?? [];
    const value = (...terms: string[]) => {
      const found = stats.find((item) => terms.some((term) => norm(item.type?.name).includes(term) || norm(item.type?.code).includes(term)));
      return numericValue(found) ?? 0;
    };
    const played = value("matchesplayed", "played");
    const goalsFor = value("goalsfor", "goals scored", "goals");
    const goalsAgainst = value("goalsagainst", "goals conceded");
    const wins = value("wins", "won");
    table.set(id, { attack: 1, defense: 1, winRate: played ? wins / played : 0, rank: row.position ?? 0, played, goalsFor, goalsAgainst });
  }
  const values = [...table.values()].filter((row) => row.played > 0);
  if (!values.length) return table;
  const avgFor = values.reduce((sum, row) => sum + row.goalsFor / row.played, 0) / values.length;
  const avgAgainst = values.reduce((sum, row) => sum + row.goalsAgainst / row.played, 0) / values.length;
  for (const row of values) {
    const weight = row.played / (row.played + 10);
    row.attack = Math.max(0.45, Math.min(2.2, 1 + (row.goalsFor / row.played / Math.max(avgFor, 0.2) - 1) * weight));
    row.defense = Math.max(0.45, Math.min(2.2, 1 + (row.goalsAgainst / row.played / Math.max(avgAgainst, 0.2) - 1) * weight));
  }
  return table;
}

export async function fetchSportmonksTeamStats(teamId: string, seasonId: string): Promise<TeamSeasonStats | null> {
  const stats = await fetchSportmonksTeamSeasonStats(teamId, seasonId);
  const select = (terms: string[]) => {
    const found = stats.find((item) => terms.some((term) => norm(item.type?.name).includes(term) || norm(item.type?.code).includes(term)));
    return numericValue(found) ?? 0;
  };
  const played = select(["matchesplayed", "appearances"]);
  const cornersWon = select(["cornerstaken", "cornerswon", "cornerkicks", "corners"]);
  const yellowCards = select(["yellowcards", "yellow_cards", "yellow card"]);
  if (played < 3 || cornersWon <= 0) return null;
  return { played, cornersWon, cornersLost: select(["cornersagainst", "opponentcorners"]) || cornersWon, shots: select(["shotstotal", "totalshots"]), shotsOnTarget: select(["shotson target", "shotsontarget"]), yellowCards };
}
