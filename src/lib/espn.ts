/**
 * ESPN açık skor API'si — GOL RADAR AI'nın gerçek veri kaynağı.
 * Anahtar gerekmez; tüm istekler Next.js fetch cache'i üzerinden önbelleklenir.
 */

export interface EspnLeague {
  slug: string;
  name: string;
  shortName: string;
  country: string;
  flag: string;
  tier: 1 | 2;
}

export const LEAGUES: EspnLeague[] = [
  { slug: "eng.1", name: "Premier League", shortName: "Premier Lig", country: "İngiltere", flag: "🏴", tier: 1 },
  { slug: "esp.1", name: "LaLiga", shortName: "LaLiga", country: "İspanya", flag: "🇪🇸", tier: 1 },
  { slug: "ger.1", name: "Bundesliga", shortName: "Bundesliga", country: "Almanya", flag: "🇩🇪", tier: 1 },
  { slug: "ita.1", name: "Serie A", shortName: "Serie A", country: "İtalya", flag: "🇮🇹", tier: 1 },
  { slug: "fra.1", name: "Ligue 1", shortName: "Ligue 1", country: "Fransa", flag: "🇫🇷", tier: 1 },
  { slug: "tur.1", name: "Turkish Super Lig", shortName: "Süper Lig", country: "Türkiye", flag: "🇹🇷", tier: 1 },
  { slug: "ned.1", name: "Eredivisie", shortName: "Eredivisie", country: "Hollanda", flag: "🇳🇱", tier: 1 },
  { slug: "por.1", name: "Primeira Liga", shortName: "Primeira Liga", country: "Portekiz", flag: "🇵🇹", tier: 1 },
  { slug: "bel.1", name: "Belgian Pro League", shortName: "Pro League", country: "Belçika", flag: "🇧🇪", tier: 1 },
  { slug: "sco.1", name: "Scottish Premiership", shortName: "Premiership", country: "İskoçya", flag: "🏴", tier: 1 },
  { slug: "bra.1", name: "Brasileirão", shortName: "Brasileirão", country: "Brezilya", flag: "🇧🇷", tier: 1 },
  { slug: "usa.1", name: "MLS", shortName: "MLS", country: "ABD", flag: "🇺🇸", tier: 1 },
  { slug: "mex.1", name: "Liga MX", shortName: "Liga MX", country: "Meksika", flag: "🇲🇽", tier: 1 },
  { slug: "eng.2", name: "English Championship", shortName: "Championship", country: "İngiltere", flag: "🏴", tier: 2 },
  { slug: "ger.2", name: "2. Bundesliga", shortName: "2. Bundesliga", country: "Almanya", flag: "🇩🇪", tier: 2 },
  { slug: "ita.2", name: "Serie B", shortName: "Serie B", country: "İtalya", flag: "🇮🇹", tier: 2 },
];

export interface EspnTeam {
  id: string;
  name: string;
  shortName: string;
  abbreviation: string;
  logo: string;
  color: string;
}

export interface EspnCompetitor {
  team: EspnTeam;
  homeAway: "home" | "away";
  score: string;
  form: string;
  winner: boolean;
}

/** Bahisçi oranlarından çıkarılmış (vig temizlenmiş) piyasa olasılıkları */
export interface EspnOdds {
  provider: string;
  home: number;
  draw: number;
  away: number;
  totalLine: number;
  over: number;
  under: number;
}

/** Takımın sezon istatistikleri (korner/şut) — sports.core.api */
export interface TeamSeasonStats {
  played: number;
  cornersWon: number;
  cornersLost: number;
  shots: number;
  shotsOnTarget: number;
}

export interface EspnEvent {
  id: string;
  date: string;
  state: "pre" | "in" | "post";
  statusDetail: string;
  clock: string;
  venue: string;
  broadcast: string;
  oddsTotal?: number;
  odds?: EspnOdds | null;
  home: EspnCompetitor;
  away: EspnCompetitor;
  league: EspnLeague;
}

export interface TeamTableRow {
  attack: number;
  defense: number;
  winRate: number;
  rank: number;
  played: number;
  goalsFor: number;
  goalsAgainst: number;
}

export type LeagueTable = Map<string, TeamTableRow>;

/**
 * ESPN'in aynı API'sini sunan iki host var. Datacenter IP'lerinden (Render gibi)
 * `site.api` 403 dönerken `site.web.api` çalışıyor → önce web host denenir.
 */
const ESPN_HOSTS = ["site.web.api.espn.com", "site.api.espn.com"] as const;

const ESPN_BASE = `https://${ESPN_HOSTS[0]}/apis/site/v2/sports/soccer`;

/** ESPN host'unu sırayla denemek için aynı isteğin host varyantları */
function hostVariants(url: string): string[] {
  if (!/^https:\/\/(site\.(web\.)?api\.espn\.com)\//.test(url)) return [url];
  return ESPN_HOSTS.map((host) => url.replace(/^https:\/\/[^/]+/, `https://${host}`));
}

/** ESPN datacenter IP'lerinde çıplak istekleri kısıtlayabiliyor → tarayıcı benzeri başlıklar */
const ESPN_HEADERS = {
  accept: "application/json, text/plain, */*",
  "accept-language": "tr-TR,tr;q=0.9,en;q=0.8",
  "user-agent":
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  referer: "https://www.espn.com/",
} as const;

export interface EspnDiagnostic {
  url: string;
  status: number | null;
  ok: boolean;
  bytes: number;
  error?: string;
}

const lastDiagnostics: EspnDiagnostic[] = [];

export function getEspnDiagnostics(): EspnDiagnostic[] {
  return [...lastDiagnostics];
}

async function espnJson<T>(url: string, revalidate: number): Promise<T | null> {
  let lastError = "";

  for (const target of hostVariants(url)) {
    for (let attempt = 1; attempt <= 2; attempt += 1) {
      try {
        const response = await fetch(target, {
          headers: ESPN_HEADERS,
          next: { revalidate },
          signal: AbortSignal.timeout(7_000),
        });

        const text = await response.text();
        if (response.ok && text.length > 0) {
          try {
            const parsed = JSON.parse(text) as T;
            record({ url: target, status: response.status, ok: true, bytes: text.length });
            return parsed;
          } catch {
            lastError = "gövde JSON değil";
          }
        } else {
          lastError = `HTTP ${response.status}`;
        }
        record({ url: target, status: response.status, ok: false, bytes: text.length, error: lastError });
      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        record({ url: target, status: null, ok: false, bytes: 0, error: lastError });
      }

      if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 150));
    }
  }

  console.warn(`[espn] istek başarısız (${lastError}): ${url}`);
  return null;
}

function record(diagnostic: EspnDiagnostic): void {
  lastDiagnostics.unshift(diagnostic);
  if (lastDiagnostics.length > 40) lastDiagnostics.pop();
}

/** Europe/Istanbul günü — YYYYMMDD */
export function istanbulDateKey(date: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
  return parts.replaceAll("-", "");
}

interface RawScoreboard {
  events?: RawEvent[];
}

interface RawEvent {
  id: string;
  date: string;
  competitions?: {
    status?: {
      displayClock?: string;
      type?: { state?: string; shortDetail?: string; detail?: string; description?: string };
    };
    venue?: { fullName?: string };
    broadcasts?: { names?: string[] }[];
    odds?: { overUnder?: number }[];
    competitors?: {
      homeAway?: string;
      score?: string;
      form?: string;
      winner?: boolean;
      team?: {
        id?: string;
        displayName?: string;
        shortDisplayName?: string;
        abbreviation?: string;
        logo?: string;
        color?: string;
      };
    }[];
  }[];
}

function mapTeam(raw: NonNullable<NonNullable<RawEvent["competitions"]>[number]["competitors"]>[number]): EspnCompetitor {
  const team = raw.team ?? {};
  return {
    team: {
      id: String(team.id ?? ""),
      name: team.displayName ?? "Bilinmeyen",
      shortName: team.shortDisplayName ?? team.abbreviation ?? "?",
      abbreviation: team.abbreviation ?? "?",
      logo: team.logo ?? "",
      color: team.color ? `#${team.color}` : "#3ddc84",
    },
    homeAway: raw.homeAway === "away" ? "away" : "home",
    score: raw.score ?? "0",
    form: raw.form ?? "",
    winner: Boolean(raw.winner),
  };
}

/** Amerikan oran → olasılık (vig öncesi) */
function americanToProb(raw: unknown): number | null {
  const value = typeof raw === "string" ? Number.parseInt(raw.replace("+", ""), 10) : typeof raw === "number" ? raw : NaN;
  if (!Number.isFinite(value) || value === 0) return null;
  return value > 0 ? 100 / (value + 100) : -value / (-value + 100);
}

function normalizePair(a: number | null, b: number | null): [number, number] | null {
  if (a === null || b === null) return null;
  const total = a + b;
  if (total <= 0) return null;
  return [a / total, b / total];
}

function parseOdds(raw: unknown, provider: string | undefined): EspnOdds | null {
  const odds = raw as
    | {
        moneyline?: { home?: { close?: { odds?: unknown } }; draw?: { close?: { odds?: unknown } }; away?: { close?: { odds?: unknown } } };
        total?: {
          over?: { close?: { line?: unknown; odds?: unknown } };
          under?: { close?: { line?: unknown; odds?: unknown } };
        };
      }
    | undefined;
  if (!odds?.moneyline) return null;

  const homeRaw = americanToProb(odds.moneyline.home?.close?.odds);
  const drawRaw = americanToProb(odds.moneyline.draw?.close?.odds);
  const awayRaw = americanToProb(odds.moneyline.away?.close?.odds);

  let home = 0;
  let draw = 0;
  let away = 0;
  if (homeRaw !== null && awayRaw !== null && drawRaw !== null) {
    const sum = homeRaw + drawRaw + awayRaw;
    home = homeRaw / sum;
    draw = drawRaw / sum;
    away = awayRaw / sum;
  } else {
    return null;
  }

  const overRaw = americanToProb(odds.total?.over?.close?.odds);
  const underRaw = americanToProb(odds.total?.under?.close?.odds);
  const pair = normalizePair(overRaw, underRaw);
  const lineRaw = String(odds.total?.over?.close?.line ?? "");
  const parsedLine = Number.parseFloat(lineRaw.replace(/[^0-9.]/g, ""));

  return {
    provider: provider ?? "ESPN",
    home: Math.round(home * 1000) / 1000,
    draw: Math.round(draw * 1000) / 1000,
    away: Math.round(away * 1000) / 1000,
    totalLine: Number.isFinite(parsedLine) ? parsedLine : 2.5,
    over: pair ? Math.round(pair[0] * 1000) / 1000 : 0.5,
    under: pair ? Math.round(pair[1] * 1000) / 1000 : 0.5,
  };
}

/** Takım sezon istatistikleri: korner ve şut ortalamaları için */
export async function fetchTeamStats(
  leagueSlug: string,
  teamId: string,
  year: number,
): Promise<TeamSeasonStats | null> {
  const data = await espnJson<{
    splits?: { categories?: { stats?: { name?: string; value?: number }[] }[] };
  }>(
    `https://sports.core.api.espn.com/v2/sports/soccer/leagues/${leagueSlug}/seasons/${year}/types/1/teams/${teamId}/statistics/0`,
    21600,
  );
  const categories = data?.splits?.categories ?? [];
  if (categories.length === 0) return null;

  const stats = new Map<string, number>();
  for (const category of categories) {
    for (const stat of category.stats ?? []) {
      if (stat.name) stats.set(stat.name, stat.value ?? 0);
    }
  }

  const played = Math.max(stats.get("appearances") ?? 0, 0);
  const cornersWon = stats.get("wonCorners") ?? 0;
  if (played < 3 || cornersWon <= 0) return null;

  return {
    played,
    cornersWon,
    cornersLost: stats.get("lostCorners") ?? cornersWon,
    shots: stats.get("totalShots") ?? 0,
    shotsOnTarget: stats.get("shotsOnTarget") ?? 0,
  };
}

/** Belirli bir günün fikstürü (tek lig) */
export async function fetchLeagueEvents(league: EspnLeague, dateKey: string): Promise<EspnEvent[]> {
  const data = await espnJson<RawScoreboard>(
    `${ESPN_BASE}/${league.slug}/scoreboard?dates=${dateKey}&limit=100`,
    120,
  );
  if (!data?.events) return [];

  return data.events.flatMap((event) => {
    const competition = event.competitions?.[0];
    const competitors = competition?.competitors ?? [];
    const home = competitors.find((c) => c.homeAway === "home");
    const away = competitors.find((c) => c.homeAway === "away");
    if (!home || !away) return [];

    const state =
      competition?.status?.type?.state === "in"
        ? "in"
        : competition?.status?.type?.state === "post"
          ? "post"
          : "pre";

    return [
      {
        id: event.id,
        date: event.date,
        state,
        statusDetail:
          competition?.status?.type?.shortDetail ??
          competition?.status?.type?.detail ??
          (state === "pre" ? "Başlamadı" : ""),
        clock: competition?.status?.displayClock ?? "",
        venue: competition?.venue?.fullName ?? "",
        broadcast: competition?.broadcasts?.[0]?.names?.[0] ?? "",
        oddsTotal: competition?.odds?.[0]?.overUnder,
        odds: parseOdds(competition?.odds?.[0], (competition?.odds?.[0] as { provider?: { name?: string } })?.provider?.name),
        home: mapTeam(home),
        away: mapTeam(away),
        league,
      },
    ];
  });
}

interface RawStandings {
  children?: {
    standings?: {
      entries?: {
        team?: { id?: string; displayName?: string };
        stats?: { name?: string; value?: number; displayValue?: string }[];
      }[];
    };
  }[];
}

/** Ligin puan durumundan hücum/savunma katsayıları (lig ortalamasına göre) */
export async function fetchLeagueTable(league: EspnLeague): Promise<LeagueTable> {
  const data = await espnJson<RawStandings>(
    `https://site.api.espn.com/apis/v2/sports/soccer/${league.slug}/standings`,
    21600,
  );
  const entries = data?.children?.[0]?.standings?.entries ?? [];
  if (entries.length === 0) return new Map();

  const rows = entries.flatMap((entry) => {
    const stats = new Map((entry.stats ?? []).map((s) => [s.name ?? "", s.value ?? 0]));
    const played = stats.get("gamesPlayed") ?? 0;
    if (!entry.team?.id || played < 3) return [];
    return [
      {
        id: String(entry.team.id),
        played,
        goalsFor: stats.get("pointsFor") ?? 0,
        goalsAgainst: stats.get("pointsAgainst") ?? 0,
        wins: stats.get("wins") ?? 0,
        rank: Math.round(stats.get("rank") ?? 0),
      },
    ];
  });

  if (rows.length === 0) return new Map();

  const avgFor =
    rows.reduce((acc, row) => acc + row.goalsFor / row.played, 0) / rows.length;
  const avgAgainst =
    rows.reduce((acc, row) => acc + row.goalsAgainst / row.played, 0) / rows.length;

  const table: LeagueTable = new Map();
  for (const row of rows) {
    // Küçültme (shrinkage): az maç oynayan takımların uç katsayılarını 1.0'a çeker
    const weight = row.played / (row.played + 10);
    const rawAttack = row.goalsFor / row.played / Math.max(avgFor, 0.2);
    const rawDefense = row.goalsAgainst / row.played / Math.max(avgAgainst, 0.2);
    table.set(row.id, {
      attack: clampNumber(1 + (rawAttack - 1) * weight, 0.45, 2.2),
      defense: clampNumber(1 + (rawDefense - 1) * weight, 0.45, 2.2),
      winRate: row.wins / row.played,
      rank: row.rank,
      played: row.played,
      goalsFor: row.goalsFor,
      goalsAgainst: row.goalsAgainst,
    });
  }
  return table;
}

export interface LiveTeamStats {
  corners: number | null;
  shots: number | null;
  shotsOnTarget: number | null;
  possession: number | null;
}

export interface LiveEvent {
  clock: string;
  type: string;
  text: string;
  teamId: string | null;
}

export interface MatchSummary {
  homeStats: LiveTeamStats;
  awayStats: LiveTeamStats;
  events: LiveEvent[];
}

interface RawSummary {
  boxscore?: {
    teams?: {
      team?: { id?: string };
      statistics?: { name?: string; displayValue?: string }[];
    }[];
  };
  keyEvents?: {
    clock?: { displayValue?: string };
    type?: { text?: string };
    text?: string;
    team?: { id?: string };
  }[];
}

const EMPTY_STATS: LiveTeamStats = {
  corners: null,
  shots: null,
  shotsOnTarget: null,
  possession: null,
};

/** Canlı maçlar için korner/şut/olay dökümü (yalnız canlı maçlarda çağrılır) */
export async function fetchMatchSummary(
  leagueSlug: string,
  eventId: string,
): Promise<MatchSummary | null> {
  const data = await espnJson<RawSummary>(
    `${ESPN_BASE}/${leagueSlug}/summary?event=${eventId}`,
    30,
  );
  if (!data) return null;

  const statsFor = (team?: { statistics?: { name?: string; displayValue?: string }[] }): LiveTeamStats => {
    if (!team?.statistics) return EMPTY_STATS;
    const map = new Map(team.statistics.map((s) => [s.name ?? "", s.displayValue ?? ""]));
    const num = (key: string): number | null => {
      const raw = map.get(key);
      if (raw === undefined || raw === "") return null;
      const parsed = Number.parseFloat(raw);
      return Number.isFinite(parsed) ? parsed : null;
    };
    return {
      corners: num("wonCorners"),
      shots: num("totalShots"),
      shotsOnTarget: num("shotsOnTarget"),
      possession: num("possessionPct"),
    };
  };

  const teams = data.boxscore?.teams ?? [];
  const [first, second] = teams;

  return {
    homeStats: statsFor(first),
    awayStats: statsFor(second),
    events: (data.keyEvents ?? []).slice(-8).map((event) => ({
      clock: event.clock?.displayValue ?? "",
      type: event.type?.text ?? "",
      text: event.text ?? "",
      teamId: event.team?.id ? String(event.team.id) : null,
    })),
  };
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
