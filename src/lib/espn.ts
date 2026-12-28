/**
 * ESPN açık skor API'si — GOL RADAR AI'nın gerçek veri kaynağı.
 * Anahtar gerekmez; tüm istekler Next.js fetch cache'i üzerinden önbelleklenir.
 */
import {
  fetchSportmonksFixture,
  fetchSportmonksFixtures,
  fetchSportmonksTable,
  fetchSportmonksTeamStats,
  mapSportmonksFixture,
  mapSportmonksSummary,
  parseSportmonksSlug,
  sportmonksConfigured,
} from "./sportmonks";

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
  /** Toplam sezon sarı kartı; sağlayıcı yoksa 0 bırakılır. */
  yellowCards: number;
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
  uid?: string;
  date: string;
  competitions?: {
    status?: {
      displayClock?: string;
      type?: { state?: string; shortDetail?: string; detail?: string; description?: string };
    };
    venue?: { fullName?: string };
    broadcasts?: { names?: string[] }[];
    odds?: {
      overUnder?: number;
      provider?: { name?: string };
      moneyline?: {
        home?: { close?: { odds?: unknown } };
        draw?: { close?: { odds?: unknown } };
        away?: { close?: { odds?: unknown } };
      };
      total?: {
        over?: { close?: { line?: unknown; odds?: unknown } };
        under?: { close?: { line?: unknown; odds?: unknown } };
      };
    }[];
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

/** Takım sezon istatistikleri: korner, şut ve varsa sarı kart ortalamaları için */
export async function fetchTeamStats(
  leagueSlug: string,
  teamId: string,
  year: number,
): Promise<TeamSeasonStats | null> {
  const sportmonks = parseSportmonksSlug(leagueSlug);
  if (sportmonks) return fetchSportmonksTeamStats(teamId, sportmonks.seasonId);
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
    yellowCards: stats.get("yellowCards") ?? stats.get("totalYellowCards") ?? stats.get("yellowCardsTotal") ?? 0,
  };
}


/* ------------------------------------------------------------------ *
 * Dünya geneli skor tahtası: tek istekte günün TÜM futbol maçları
 * ------------------------------------------------------------------ */

interface LeagueMeta {
  slug: string;
  name: string;
}

const COUNTRY_BY_PREFIX: Record<string, { country: string; flag: string }> = {
  eng: { country: "İngiltere", flag: "🏴" },
  esp: { country: "İspanya", flag: "🇪🇸" },
  ger: { country: "Almanya", flag: "🇩🇪" },
  ita: { country: "İtalya", flag: "🇮🇹" },
  fra: { country: "Fransa", flag: "🇫🇷" },
  tur: { country: "Türkiye", flag: "🇹🇷" },
  ned: { country: "Hollanda", flag: "🇳🇱" },
  por: { country: "Portekiz", flag: "🇵🇹" },
  bel: { country: "Belçika", flag: "🇧🇪" },
  sco: { country: "İskoçya", flag: "🏴" },
  bra: { country: "Brezilya", flag: "🇧🇷" },
  usa: { country: "ABD", flag: "🇺🇸" },
  mex: { country: "Meksika", flag: "🇲🇽" },
  arg: { country: "Arjantin", flag: "🇦🇷" },
  aut: { country: "Avusturya", flag: "🇦🇹" },
  sui: { country: "İsviçre", flag: "🇨🇭" },
  den: { country: "Danimarka", flag: "🇩🇰" },
  nor: { country: "Norveç", flag: "🇳🇴" },
  swe: { country: "İsveç", flag: "🇸🇪" },
  pol: { country: "Polonya", flag: "🇵🇱" },
  gre: { country: "Yunanistan", flag: "🇬🇷" },
  ksa: { country: "Suudi Arabistan", flag: "🇸🇦" },
  jpn: { country: "Japonya", flag: "🇯🇵" },
  kor: { country: "Güney Kore", flag: "🇰🇷" },
  chn: { country: "Çin", flag: "🇨🇳" },
  aus: { country: "Avustralya", flag: "🇦🇺" },
  ind: { country: "Hindistan", flag: "🇮🇳" },
  rus: { country: "Rusya", flag: "🇷🇺" },
  ukr: { country: "Ukrayna", flag: "🇺🇦" },
  cro: { country: "Hırvatistan", flag: "🇭🇷" },
  srb: { country: "Sırbistan", flag: "🇷🇸" },
  cze: { country: "Çekya", flag: "🇨🇿" },
  rou: { country: "Romanya", flag: "🇷🇴" },
  hun: { country: "Macaristan", flag: "🇭🇺" },
  bul: { country: "Bulgaristan", flag: "🇧🇬" },
  isr: { country: "İsrail", flag: "🇮🇱" },
  egy: { country: "Mısır", flag: "🇪🇬" },
  mar: { country: "Fas", flag: "🇲🇦" },
  rsa: { country: "Güney Afrika", flag: "🇿🇦" },
  col: { country: "Kolombiya", flag: "🇨🇴" },
  chi: { country: "Şili", flag: "🇨🇱" },
  per: { country: "Peru", flag: "🇵🇪" },
  uru: { country: "Uruguay", flag: "🇺🇾" },
  ecu: { country: "Ekvador", flag: "🇪🇨" },
  par: { country: "Paraguay", flag: "🇵🇾" },
  bol: { country: "Bolivya", flag: "🇧🇴" },
  ven: { country: "Venezuela", flag: "🇻🇪" },
  fin: { country: "Finlandiya", flag: "🇫🇮" },
  irl: { country: "İrlanda", flag: "🇮🇪" },
  wal: { country: "Galler", flag: "🏴" },
  nir: { country: "K. İrlanda", flag: "🏴" },
  svk: { country: "Slovakya", flag: "🇸🇰" },
  svn: { country: "Slovenya", flag: "🇸🇮" },
  bih: { country: "Bosna-Hersek", flag: "🇧🇦" },
  mkd: { country: "Makedonya", flag: "🇲🇰" },
  alb: { country: "Arnavutluk", flag: "🇦🇱" },
  geo: { country: "Gürcistan", flag: "🇬🇪" },
  aze: { country: "Azerbaycan", flag: "🇦🇿" },
  kaz: { country: "Kazakistan", flag: "🇰🇿" },
  cyp: { country: "Kıbrıs", flag: "🇨🇾" },
  uefa: { country: "Avrupa Kupaları", flag: "🇪🇺" },
  fifa: { country: "Dünya", flag: "🌍" },
  concacaf: { country: "CONCACAF", flag: "🌎" },
  conmebol: { country: "CONMEBOL", flag: "🌎" },
  afc: { country: "AFC", flag: "🌏" },
  caf: { country: "CAF", flag: "🌍" },
};

const TIER1_PREFIXES = new Set(["eng", "esp", "ger", "ita", "fra", "tur", "ned", "por", "bel", "sco", "bra", "usa", "mex", "uefa"]);

let catalogCache: { data: Map<string, LeagueMeta>; expires: number } | null = null;

/** ESPN lig kataloğu (id → slug/isim) — 24 saat önbellek */
async function fetchLeagueCatalog(): Promise<Map<string, LeagueMeta>> {
  if (catalogCache && Date.now() < catalogCache.expires) return catalogCache.data;

  const data = await espnJson<{ leagues?: { id?: string; slug?: string; name?: string }[] }>(
    `https://${ESPN_HOSTS[0]}/apis/site/v2/leagues/dropdown?sport=soccer&limit=400`,
    86400,
  );

  const map = new Map<string, LeagueMeta>();
  for (const league of data?.leagues ?? []) {
    if (league.id && league.slug) {
      map.set(String(league.id), { slug: league.slug, name: league.name ?? league.slug });
    }
  }
  if (map.size > 0) catalogCache = { data: map, expires: Date.now() + 24 * 60 * 60 * 1000 };
  return map;
}

function leagueFromId(id: string, catalog: Map<string, LeagueMeta>): EspnLeague {
  const meta = catalog.get(id);
  const slug = meta?.slug ?? "unknown";
  const prefix = slug.split(".")[0] ?? slug;
  const place = COUNTRY_BY_PREFIX[prefix] ?? { country: "Dünya", flag: "🌍" };
  const known = LEAGUES.find((league) => league.slug === slug);

  return {
    slug,
    name: meta?.name ?? "Futbol",
    shortName: known?.shortName ?? meta?.name ?? "Futbol",
    country: place.country,
    flag: place.flag,
    tier: TIER1_PREFIXES.has(prefix) ? 1 : 2,
  };
}

function mapEvent(event: NonNullable<RawScoreboard["events"]>[number], catalog: Map<string, LeagueMeta>): EspnEvent | null {
  const competition = event.competitions?.[0];
  const competitors = competition?.competitors ?? [];
  const home = competitors.find((c) => c.homeAway === "home");
  const away = competitors.find((c) => c.homeAway === "away");
  if (!home || !away) return null;

  const leagueId = /~l:(\d+)~/.exec(event.uid ?? "")?.[1] ?? "";
  const state =
    competition?.status?.type?.state === "in"
      ? "in"
      : competition?.status?.type?.state === "post"
        ? "post"
        : "pre";

  return {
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
    league: leagueFromId(leagueId, catalog),
  };
}

/** Istanbul günü (YYYYMMDD) */
function dayKeyOf(iso: string): string {
  return istanbulDateKey(new Date(iso));
}

/**
 * Tek istekte dünyadaki tüm futbol maçları (ESPN "all" skor tahtası).
 * Yalnızca istenen Istanbul gününe ait maçlar döner.
 */
export async function fetchAllEvents(dateKey: string): Promise<EspnEvent[]> {
  if (sportmonksConfigured()) {
    const fixtures = await fetchSportmonksFixtures(dateKey);
    return fixtures.flatMap((fixture) => {
      const event = mapSportmonksFixture(fixture);
      return event ? [event] : [];
    });
  }
  const [catalog, data] = await Promise.all([
    fetchLeagueCatalog(),
    espnJson<RawScoreboard>(`${ESPN_BASE}/all/scoreboard?dates=${dateKey}`, 120),
  ]);
  if (!data?.events) return [];

  const seen = new Set<string>();
  const events: EspnEvent[] = [];
  for (const raw of data.events) {
    const mapped = mapEvent(raw, catalog);
    if (!mapped || seen.has(mapped.id)) continue;
    if (dayKeyOf(mapped.date) !== dateKey) continue; // gün sınırı düzeltmesi
    seen.add(mapped.id);
    events.push(mapped);
  }
  return events;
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
  const sportmonks = parseSportmonksSlug(league.slug);
  if (sportmonks) return fetchSportmonksTable(sportmonks.leagueId, sportmonks.seasonId);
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

/** Son 5 maç (ESPN summary.lastFiveGames) — gerçek sonuçlar */
export interface RecentForm {
  played: number;
  wins: number;
  draws: number;
  losses: number;
  goalsFor: number;
  goalsAgainst: number;
  /** Son 5 maçta 2.5 üst gelen maç sayısı */
  over25: number;
  /** Son 5 maçta karşılıklı gol olan maç sayısı */
  btts: number;
  scores: string[];
}

export const EMPTY_FORM: RecentForm = {
  played: 0,
  wins: 0,
  draws: 0,
  losses: 0,
  goalsFor: 0,
  goalsAgainst: 0,
  over25: 0,
  btts: 0,
  scores: [],
};

/** Canlı maç durumu (ESPN summary header) */
export interface LiveStatus {
  state: "pre" | "in" | "post";
  minute: number | null;
  clock: string;
  homeScore: number | null;
  awayScore: number | null;
  statusDetail: string;
}

export interface RecentMatchRef {
  id: string;
  /** Takım bu maçı kendi sahasında mı oynadı */
  atHome: boolean;
}

export interface MatchSummary {
  homeStats: LiveTeamStats;
  awayStats: LiveTeamStats;
  /** Yalnız tam olay dökümü maç sonu wonCorners toplamıyla doğrulanırsa dolu olur. */
  firstHalfCorners: { home: number; away: number } | null;
  /** ESPN takım kimlikleri (korner/İY verisi bu kimliklerle eşleştirilir) */
  teamIds: { home: string | null; away: string | null };
  /** Son 5 maçın kimlikleri — takım bazlı ilk yarı/korner örneklemi için */
  recent: { home: RecentMatchRef[]; away: RecentMatchRef[] };
  events: LiveEvent[];
  /** Skor / dakika / durum (ESPN header) */
  live: LiveStatus | null;
  /** Her iki takımın son 5 maçı (gerçek) */
  lastFive: { home: RecentForm; away: RecentForm };
}

export interface RawSummary {
  boxscore?: {
    teams?: {
      team?: { id?: string; displayName?: string };
      statistics?: { name?: string; displayValue?: string }[];
    }[];
  };
  commentary?: {
    play?: {
      type?: { text?: string; type?: string };
      period?: { number?: number };
      team?: { id?: string; displayName?: string };
    };
  }[];
  keyEvents?: {
    clock?: { displayValue?: string };
    type?: { text?: string };
    text?: string;
    team?: { id?: string };
  }[];
  header?: {
    competitions?: {
      status?: {
        displayClock?: string;
        type?: { state?: string; detail?: string; shortDetail?: string };
      };
      competitors?: {
        homeAway?: string;
        score?: string;
      }[];
    }[];
  };
  lastFiveGames?: {
    team?: { id?: string };
    events?: {
      id?: string;
      gameDate?: string;
      score?: string;
      gameResult?: string;
      homeTeamId?: string;
      awayTeamId?: string;
      homeTeamScore?: string;
      awayTeamScore?: string;
    }[];
  }[];
}

/**
 * İlk yarı kornerlerini yalnızca ESPN olay dökümü iki takımın maç sonu
 * wonCorners toplamlarıyla birebir eşleşiyorsa kabul eder. Eksik/uyuşmayan
 * play-by-play verisi tahminde veya sonuçlandırmada kullanılmaz.
 */
export function verifiedFirstHalfCorners(data: RawSummary): { home: number; away: number } | null {
  const [home, away] = data.boxscore?.teams ?? [];
  if (!home?.team?.id || !away?.team?.id) return null;

  const totalFor = (team: NonNullable<NonNullable<RawSummary["boxscore"]>["teams"]>[number]): number | null => {
    const raw = team.statistics?.find((stat) => stat.name === "wonCorners")?.displayValue;
    const value = raw === undefined ? Number.NaN : Number(raw);
    return Number.isInteger(value) && value >= 0 ? value : null;
  };
  const homeTotal = totalFor(home);
  const awayTotal = totalFor(away);
  if (homeTotal === null || awayTotal === null) return null;

  const idsByName = new Map<string, string>();
  for (const team of [home, away]) {
    const name = team.team?.displayName?.trim().toLocaleLowerCase();
    const id = team.team?.id;
    if (name && id) idsByName.set(name, String(id));
  }

  const allCorners: Record<string, number> = { [String(home.team.id)]: 0, [String(away.team.id)]: 0 };
  const firstHalf: Record<string, number> = { [String(home.team.id)]: 0, [String(away.team.id)]: 0 };
  const commentary = data.commentary;
  if (!Array.isArray(commentary) || commentary.length === 0) return null;

  for (const item of commentary) {
    const play = item.play;
    if (!play) continue;
    if ((play.type?.type ?? "").toLowerCase() !== "corner-awarded" && play.type?.text !== "Corner Awarded") continue;
    const id = play.team?.id ? String(play.team.id) : idsByName.get(play.team?.displayName?.trim().toLocaleLowerCase() ?? "");
    const period = play.period?.number;
    if (!id || (id !== String(home.team.id) && id !== String(away.team.id)) || (period !== 1 && period !== 2)) {
      return null;
    }
    allCorners[id] = (allCorners[id] ?? 0) + 1;
    if (period === 1) firstHalf[id] = (firstHalf[id] ?? 0) + 1;
  }

  if (allCorners[String(home.team.id)] !== homeTotal || allCorners[String(away.team.id)] !== awayTotal) return null;
  return { home: firstHalf[String(home.team.id)] ?? 0, away: firstHalf[String(away.team.id)] ?? 0 };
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
  revalidate = 30,
): Promise<MatchSummary | null> {
  if (leagueSlug.startsWith("sm.")) {
    const fixtureId = eventId.replace(/^sm:/, "");
    const fixture = await fetchSportmonksFixture(fixtureId, revalidate);
    if (!fixture) return null;
    const event = mapSportmonksFixture(fixture);
    return event ? mapSportmonksSummary(fixture, event) : null;
  }
  const data = await espnJson<RawSummary>(
    `${ESPN_BASE}/${leagueSlug}/summary?event=${eventId}`,
    revalidate,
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

  const recentFor = (teamId: string | undefined): RecentMatchRef[] => {
    if (!teamId) return [];
    const entry = (data.lastFiveGames ?? []).find((item) => String(item.team?.id ?? "") === teamId);
    const refs: RecentMatchRef[] = [];
    for (const game of entry?.events ?? []) {
      const id = String(game.id ?? "");
      if (!id) continue;
      const isHome = String(game.homeTeamId ?? "") === teamId;
      const isAway = String(game.awayTeamId ?? "") === teamId;
      if (!isHome && !isAway) continue;
      refs.push({ id, atHome: isHome });
    }
    return refs;
  };

  const formFor = (teamId: string | undefined): RecentForm => {
    if (!teamId) return EMPTY_FORM;
    const entry = (data.lastFiveGames ?? []).find(
      (item) => String(item.team?.id ?? "") === teamId,
    );
    const games = entry?.events ?? [];
    if (games.length === 0) return EMPTY_FORM;

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goalsFor = 0;
    let goalsAgainst = 0;
    let over25 = 0;
    let btts = 0;
    const scores: string[] = [];

    for (const game of games) {
      const homeId = String(game.homeTeamId ?? "");
      const awayId = String(game.awayTeamId ?? "");
      const homeScore = Number.parseInt(game.homeTeamScore ?? "", 10);
      const awayScore = Number.parseInt(game.awayTeamScore ?? "", 10);
      if (!Number.isFinite(homeScore) || !Number.isFinite(awayScore)) continue;
      const isHome = homeId === teamId;
      const isAway = awayId === teamId;
      if (!isHome && !isAway) continue;
      const scored = isHome ? homeScore : awayScore;
      const conceded = isHome ? awayScore : homeScore;
      goalsFor += scored;
      goalsAgainst += conceded;
      if (scored > conceded) wins += 1;
      else if (scored === conceded) draws += 1;
      else losses += 1;
      if (scored + conceded > 2.5) over25 += 1;
      if (scored > 0 && conceded > 0) btts += 1;
      scores.push(`${scored}-${conceded}`);
    }

    const played = wins + draws + losses;
    if (played === 0) return EMPTY_FORM;
    return { played, wins, draws, losses, goalsFor, goalsAgainst, over25, btts, scores };
  };

  const homeId = first?.team?.id ? String(first.team.id) : undefined;
  const awayId = second?.team?.id ? String(second.team.id) : undefined;

  const header = data.header?.competitions?.[0];
  const rawState = header?.status?.type?.state;
  const clock = header?.status?.displayClock ?? "";
  // "45'+4'" → 45, "35'" → 35
  const minuteValue = Number.parseInt(
    clock.split("+")[0]?.replace(/[^0-9]/g, "") || "",
    10,
  );
  const scoreOf = (side: "home" | "away"): number | null => {
    const entry = (header?.competitors ?? []).find((item) => item.homeAway === side);
    const parsed = Number.parseInt(entry?.score ?? "", 10);
    return Number.isFinite(parsed) ? parsed : null;
  };

  return {
    homeStats: statsFor(first),
    awayStats: statsFor(second),
    firstHalfCorners: verifiedFirstHalfCorners(data),
    teamIds: { home: homeId ?? null, away: awayId ?? null },
    recent: { home: recentFor(homeId), away: recentFor(awayId) },
    live: {
      state: rawState === "in" || rawState === "post" ? rawState : "pre",
      minute: Number.isFinite(minuteValue) && rawState === "in" ? minuteValue : null,
      clock,
      homeScore: scoreOf("home"),
      awayScore: scoreOf("away"),
      statusDetail: header?.status?.type?.shortDetail ?? header?.status?.type?.detail ?? "",
    },
    events: (data.keyEvents ?? []).map((event) => ({
      clock: event.clock?.displayValue ?? "",
      type: event.type?.text ?? "",
      text: event.text ?? "",
      teamId: event.team?.id ? String(event.team.id) : null,
    })),
    lastFive: { home: formFor(homeId), away: formFor(awayId) },
  };
}

function clampNumber(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
