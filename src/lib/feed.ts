import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { analyzeEvent } from "./analysis";
import {
  fetchAllEvents,
  fetchLeagueTable,
  fetchMatchSummary,
  fetchTeamStats,
  istanbulDateKey,
  type EspnEvent,
  type LeagueTable,
  type MatchSummary,
  type TeamSeasonStats,
} from "./espn";
import { GOAL_SIGNAL_THRESHOLD } from "./analysis";
import type { AnalyzedMatch, HeroStats, LeagueSummary, MatchState, PickResult, TodayFeed } from "./types";

export { GOAL_SIGNAL_THRESHOLD };

const MAX_LIVE_SUMMARIES = 14;

/**
 * Hesap bellekte tutulur: taze veri 120 sn geçerli, sonrasında eski veri ANINDA
 * sunulur ve arka planda sessizce tazelenir (stale-while-revalidate).
 * Böylece buton tıklamaları / sayfa geçişleri veri beklemez.
 */
let feedCache: { key: string; at: number; feed: TodayFeed } | null = null;
let refreshing: Promise<void> | null = null;
const FEED_TTL_MS = 120_000;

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

/**
 * Öneriyi maç sonucuna göre notlar. Korner önerileri maç sonunda doğrulanamadığı
 * için (canlı korner verisi bitişte gelmiyor) notlanmaz.
 */
export function gradePick(match: AnalyzedMatch): "hit" | "miss" | null {
  if (match.state !== "post") return null;
  const home = match.home.score;
  const away = match.away.score;
  const total = home + away;
  const label = match.pick.label;

  if (label.startsWith("MS 1")) return home > away ? "hit" : "miss";
  if (label.startsWith("MS X")) return home === away ? "hit" : "miss";
  if (label.startsWith("MS 2")) return away > home ? "hit" : "miss";
  if (label.startsWith("1.5 Üst")) return total > 1.5 ? "hit" : "miss";
  if (label.startsWith("2.5 Üst")) return total > 2.5 ? "hit" : "miss";
  if (label.startsWith("3.5 Üst")) return total > 3.5 ? "hit" : "miss";
  if (label.startsWith("2.5 Alt")) return total < 2.5 ? "hit" : "miss";
  if (label.startsWith("Karşılıklı gol var")) return home > 0 && away > 0 ? "hit" : "miss";
  if (label.startsWith("KG yok")) return home > 0 && away > 0 ? "miss" : "hit";
  return null;
}

/** Süreç belleğinde tutulan öneri geçmişi (deploy/restart sonrası sıfırlanır) */
const pickLog = new Map<string, PickResult>();

function logPicks(matches: AnalyzedMatch[], dateKey: string): void {
  for (const match of matches) {
    const key = `${dateKey}:${match.id}`;
    if (pickLog.has(key) && pickLog.get(key)?.outcome !== "pending") continue;
    const graded = gradePick(match);
    pickLog.set(key, {
      key,
      dateKey,
      matchId: match.id,
      title: `${match.home.shortName} - ${match.away.shortName}`,
      league: `${match.league.flag} ${match.league.shortName}`,
      pickLabel: match.pick.label,
      market: match.pick.market,
      probability: match.pick.probability,
      confidence: match.prediction.confidence,
      outcome: graded ?? "pending",
      score: match.state === "pre" ? "—" : `${match.home.score}-${match.away.score}`,
    });
  }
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
/** YYYYMMDD → bir önceki gün */
function previousDayKey(dateKey: string): string {
  const year = Number(dateKey.slice(0, 4));
  const month = Number(dateKey.slice(4, 6));
  const day = Number(dateKey.slice(6, 8));
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return `${date.getUTCFullYear()}${String(date.getUTCMonth() + 1).padStart(2, "0")}${String(
    date.getUTCDate(),
  ).padStart(2, "0")}`;
}

/** Arka planda tazeleme (aynı anda tek istek) */
function refreshInBackground(dateKey: string): void {
  if (refreshing) return;
  refreshing = buildFeed(dateKey)
    .then((feed) => {
      feedCache = { key: dateKey, at: Date.now(), feed };
    })
    .catch(() => {
      /* sessiz: eski veri gösterilmeye devam eder */
    })
    .finally(() => {
      refreshing = null;
    });
}

export async function getTodayFeed(): Promise<TodayFeed> {
  const dateKey = istanbulDateKey();
  if (feedCache && feedCache.key === dateKey) {
    if (Date.now() - feedCache.at < FEED_TTL_MS) return feedCache.feed;
    refreshInBackground(dateKey);
    return feedCache.feed;
  }
  return buildFeed(dateKey);
}

async function buildFeed(dateKey: string): Promise<TodayFeed> {
  // Tek istekte dünyadaki tüm maçlar (dün + bugün), sonra Istanbul gününe göre süzülür
  const [todayEvents, previousEvents] = await Promise.all([
    fetchAllEvents(dateKey),
    fetchAllEvents(previousDayKey(dateKey)),
  ]);

  // Gün sınırı: gece yarısını geçen maçlar için dün de çekilir ama
  // yalnızca BUGÜN (Istanbul) oynanan maçlar listeye girer.
  const dayOf = (iso: string): string => {
    const digits = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Europe/Istanbul",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    })
      .format(new Date(iso))
      .replaceAll("-", "");
    return digits;
  };

  const byId = new Map<string, EspnEvent>();
  for (const event of [...previousEvents, ...todayEvents]) {
    if (dayOf(event.date) !== dateKey) continue;
    byId.set(event.id, event);
  }
  const events = [...byId.values()];

  // Puan durumu yalnızca bugün maçı olan ligler için (en fazla 14 lig, 4'erli gruplar)
  const leagueSlugs = [...new Set(events.map((event) => event.league.slug))]
    .filter((slug) => slug !== "unknown")
    .slice(0, 14);

  const tableByLeague = new Map<string, LeagueTable>();
  const TABLE_CHUNK = 4;
  for (let i = 0; i < leagueSlugs.length; i += TABLE_CHUNK) {
    const chunk = leagueSlugs.slice(i, i + TABLE_CHUNK);
    const results = await Promise.all(
      chunk.map(async (slug) => ({
        slug,
        table: await fetchLeagueTable({
          slug,
          name: slug,
          shortName: slug,
          country: "",
          flag: "",
          tier: 1,
        }),
      })),
    );
    for (const { slug, table } of results) tableByLeague.set(slug, table);
  }

  const emptyTable: LeagueTable = new Map();
  const rawEvents: { event: EspnEvent; table: LeagueTable }[] = events.map((event) => ({
    event,
    table: tableByLeague.get(event.league.slug) ?? emptyTable,
  }));

  // Canlı maç kalmadığı için canlı özet (şut/korner) çekilmez
  const summaries = new Map<string, MatchSummary>();

  // Maç önü zenginleştirme: takım sezon istatistikleri (gerçek korner ortalamaları)
  const MAX_ENRICHED = 20;
  const preEvents = rawEvents
    .filter(({ event }) => event.state === "pre")
    .slice(0, MAX_ENRICHED);
  const seasonYear = Number(dateKey.slice(0, 4));
  const teamStats = new Map<string, TeamSeasonStats | null>();

  const ENRICH_CHUNK = 4;
  for (let i = 0; i < preEvents.length; i += ENRICH_CHUNK) {
    const chunk = preEvents.slice(i, i + ENRICH_CHUNK);
    await Promise.all(
      chunk.flatMap(({ event }) => [
        (async () => {
          const key = `${event.league.slug}:${event.home.team.id}`;
          if (!teamStats.has(key)) {
            teamStats.set(key, await fetchTeamStats(event.league.slug, event.home.team.id, seasonYear));
          }
        })(),
        (async () => {
          const key = `${event.league.slug}:${event.away.team.id}`;
          if (!teamStats.has(key)) {
            teamStats.set(key, await fetchTeamStats(event.league.slug, event.away.team.id, seasonYear));
          }
        })(),
      ]),
    );
  }

  const matches = sortMatches(
    rawEvents
      // Canlı maç yok: sadece maç önü ve bitmiş maçlar (başarı takibi için) tutulur
      .filter(({ event }) => event.state !== "in")
      .map(({ event, table }) => {
      const extras =
        event.state === "pre"
          ? {
              homeStats: teamStats.get(`${event.league.slug}:${event.home.team.id}`) ?? null,
              awayStats: teamStats.get(`${event.league.slug}:${event.away.team.id}`) ?? null,
            }
          : undefined;
      return analyzeEvent(event, table, summaries.get(event.id) ?? null, extras);
    }),
  );

  logPicks(matches, dateKey);

  const feed: TodayFeed = {
    dateKey,
    dateLabel: dateLabel(dateKey),
    generatedAt: new Date().toISOString(),
    source: "espn",
    matches,
    leagues: buildLeagueSummary(matches),
    stats: buildStats(matches),
    degraded: matches.length === 0,
  };

  feedCache = { key: dateKey, at: Date.now(), feed };
  return feed;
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

/** Maç önü gol üstü (1.5 / 2.5) en güvenilir maçlar */
export function goalBoard(matches: AnalyzedMatch[], limit = 3): AnalyzedMatch[] {
  return [...matches]
    .filter((match) => match.state === "pre")
    .sort(
      (a, b) =>
        b.goalScore - a.goalScore ||
        (b.goalRec?.probability ?? 0) - (a.goalRec?.probability ?? 0),
    )
    .slice(0, limit);
}

/**
 * Maç önü korner üstü en güvenilir maçlar.
 * `exclude` verilirse önce farklı maçlar seçilir → aynı maçlar her piyasada tekrar etmez.
 */
export function cornerTopBoard(
  matches: AnalyzedMatch[],
  limit = 3,
  exclude: string[] = [],
): AnalyzedMatch[] {
  const pool = [...matches]
    .filter((match) => match.state === "pre" && match.cornerPick !== null)
    .sort((a, b) => b.cornerScore - a.cornerScore);

  const fresh = pool.filter((match) => !exclude.includes(match.id));
  if (fresh.length >= limit) return fresh.slice(0, limit);

  const fallback = pool.filter((match) => exclude.includes(match.id)).slice(0, limit - fresh.length);
  return [...fresh, ...fallback];
}

/**
 * Tek bir gol hattı (1.5 veya 2.5 üst) için en güvenilir maç önü maçlar.
 * Sıralama: piyasa ile harmanlanmış hat olasılığı, eşitlikte gol güveni.
 */
export function goalLineBoard(
  matches: AnalyzedMatch[],
  line: 1.5 | 2.5,
  limit = 3,
  exclude: string[] = [],
): AnalyzedMatch[] {
  const key = line === 1.5 ? "over15" : "over25";
  const pool = [...matches]
    .filter((match) => match.state === "pre")
    .sort(
      (a, b) =>
        b.goalProb[key] + b.goalScore / 2000 - (a.goalProb[key] + a.goalScore / 2000),
    );

  const fresh = pool.filter((match) => !exclude.includes(match.id));
  if (fresh.length >= limit) return fresh.slice(0, limit);
  return [...fresh, ...pool.filter((match) => exclude.includes(match.id))].slice(0, limit);
}

export interface FirstHalfRow {
  match: AnalyzedMatch;
  /** İY 1.5 üst = ilk yarıda 2+ gol olasılığı */
  probability: number;
  lambda: number;
  reasons: string[];
}

/**
 * İlk yarı 1.5 üst (ilk yarıda 2+ gol) ihtimali en yüksek maç önü maçlar.
 * Yüzdeye göre azalan sıralanır, her satır için modelin gerekçeleri üretilir.
 */
export function firstHalfBoard(matches: AnalyzedMatch[], limit = 20): FirstHalfRow[] {
  return [...matches]
    .filter((match) => match.state === "pre")
    .sort(
      (a, b) =>
        b.firstHalf.over15 - a.firstHalf.over15 ||
        b.prediction.xgHome + b.prediction.xgAway - (a.prediction.xgHome + a.prediction.xgAway),
    )
    .slice(0, limit)
    .map((match) => {
      const totalXg = match.prediction.xgHome + match.prediction.xgAway;
      const lambda = match.firstHalf.lambda;
      const over15 = match.firstHalf.over15;
      const reasons: string[] = [
        `İlk yarıda 2+ gol ihtimali %${Math.round(over15 * 100)}: toplam gol beklentisi ${totalXg.toFixed(
          2,
        )}, bunun ${lambda.toFixed(2)} gollük kısmı ilk yarıya düşüyor.`,
        `Maç geneli 2.5 üst %${Math.round(match.goalProb.over25 * 100)} — yüksek gol beklentisi ilk yarıya da yansıyor.`,
        `xG dağılımı: ${match.home.shortName} ${match.prediction.xgHome.toFixed(2)} · ${
          match.away.shortName
        } ${match.prediction.xgAway.toFixed(2)} — form (eski→yeni): ${
          match.home.strength.form || "—"
        } / ${match.away.strength.form || "—"}.`,
      ];

      if (match.odds) {
        reasons.push(
          `${match.odds.provider} piyasası toplam ${match.odds.totalLine} çizgisinde üstü %${Math.round(
            match.odds.over * 100,
          )} görüyor.`,
        );
      }

      if (match.teamStats?.home && match.teamStats?.away) {
        const homeShots = match.teamStats.home.shots / Math.max(1, match.teamStats.home.played);
        const awayShots = match.teamStats.away.shots / Math.max(1, match.teamStats.away.played);
        reasons.push(
          `Maç başına şut: ${match.home.shortName} ${homeShots.toFixed(1)} · ${match.away.shortName} ${awayShots.toFixed(
            1,
          )} — yüksek şut hacmi erken golleri destekliyor.`,
        );
      }

      return { match, probability: over15, lambda, reasons };
    });
}

/**
 * Belirli bir korner üst hattı (7.5 / 8.5 / 9.5) için en güvenilir maç önü maçlar.
 */
export function cornerLineBoard(
  matches: AnalyzedMatch[],
  line: 7.5 | 8.5 | 9.5,
  limit = 3,
  exclude: string[] = [],
): AnalyzedMatch[] {
  const probabilityOf = (match: AnalyzedMatch): number =>
    match.cornerLines.find((item) => item.line === line)?.probability ?? 0;

  const pool = [...matches]
    .filter((match) => match.state === "pre" && probabilityOf(match) > 0)
    .sort((a, b) => probabilityOf(b) - probabilityOf(a) || b.cornerScore - a.cornerScore);

  const fresh = pool.filter((match) => !exclude.includes(match.id));
  if (fresh.length >= limit) return fresh.slice(0, limit);
  return [...fresh, ...pool.filter((match) => exclude.includes(match.id))].slice(0, limit);
}

/** Maç önü en güvenilir maçlar (gol + korner önerisi birlikte) */
export function mostReliableUpcoming(matches: AnalyzedMatch[], limit = 3): AnalyzedMatch[] {
  return [...matches]
    .filter((m) => m.state === "pre")
    .sort(
      (a, b) =>
        b.reliability - a.reliability ||
        (b.goalRec?.probability ?? 0) - (a.goalRec?.probability ?? 0),
    )
    .slice(0, limit);
}

/** Yüzdesi en yüksek öneriler — 1. sıra en yüksek yüzde */
export function topByProbability(matches: AnalyzedMatch[], limit = 8): AnalyzedMatch[] {
  return [...matches]
    .filter((m) => m.state !== "post")
    .sort(
      (a, b) =>
        b.pick.probability - a.pick.probability || b.prediction.confidence - a.prediction.confidence,
    )
    .slice(0, limit);
}

/** Gol sinyali %75 ve üzeri olan maçlar */
export function goalSignalMatches(
  matches: AnalyzedMatch[],
  threshold = GOAL_SIGNAL_THRESHOLD,
): AnalyzedMatch[] {
  return [...matches]
    .filter((m) => m.goalSignal !== null && m.goalSignal.probability >= threshold)
    .sort(
      (a, b) =>
        (b.goalSignal?.probability ?? 0) - (a.goalSignal?.probability ?? 0) ||
        b.prediction.confidence - a.prediction.confidence,
    );
}

/** Başarı takibi: bugünün önerileri + kazanma oranı */
export function pickBoard(matches: AnalyzedMatch[], dateKey: string): {
  rows: PickResult[];
  wins: number;
  losses: number;
  pending: number;
  rate: number | null;
} {
  logPicks(matches, dateKey);
  const rows = [...pickLog.values()]
    .filter((row) => row.dateKey === dateKey)
    .sort((a, b) => {
      const rank = (r: PickResult) => (r.outcome === "pending" ? 1 : 0);
      if (rank(a) !== rank(b)) return rank(a) - rank(b);
      return b.probability - a.probability;
    });

  const wins = rows.filter((r) => r.outcome === "hit").length;
  const losses = rows.filter((r) => r.outcome === "miss").length;
  const pending = rows.filter((r) => r.outcome === "pending").length;
  const decided = wins + losses;
  return { rows, wins, losses, pending, rate: decided > 0 ? wins / decided : null };
}

/* ==========================================================================
   GÜNÜN KİLİTLİ BAHİSLERİ
   Liste bir kez seçilir; maç başlasa, bitse ya da fikstürden düşse bile
   seçilen maçlar ve o günkü (maç önü) yüzdeleri sabit kalır.
   ========================================================================== */

export interface BoardPick {
  /** Kilitlendiği andaki maç önü analizi */
  match: AnalyzedMatch;
  /** Güncel durum: maç bittiyse skor, başladıysa işaret */
  status: { state: MatchState; score: string; minute: number | null } | null;
  /** İlk yarı satırları için gerekçeler */
  reasons?: string[];
}

export interface LockedBoards {
  dateKey: string;
  lockedAt: string;
  over25: BoardPick[];
  corner75: BoardPick[];
  corner85: BoardPick[];
  corner95: BoardPick[];
  ht15: BoardPick[];
}

const LOCK_FILE = join(process.cwd(), ".board-lock.json");
let boardLock: LockedBoards | null = null;
let lockRead = false;

function readLock(dateKey: string): LockedBoards | null {
  if (!lockRead) {
    lockRead = true;
    try {
      const parsed = JSON.parse(readFileSync(LOCK_FILE, "utf8")) as LockedBoards;
      const complete =
        Array.isArray(parsed?.over25) &&
        Array.isArray(parsed?.corner75) &&
        Array.isArray(parsed?.corner85) &&
        Array.isArray(parsed?.corner95) &&
        Array.isArray(parsed?.ht15) &&
        (parsed.over25[0]?.match?.firstHalf?.over15 ?? 0) > 0;
      if (parsed?.dateKey === dateKey && complete) boardLock = parsed;
    } catch {
      /* kilit dosyası yoksa sorun değil */
    }
  }
  return boardLock && boardLock.dateKey === dateKey ? boardLock : null;
}

function writeLock(lock: LockedBoards): void {
  boardLock = lock;
  try {
    writeFileSync(LOCK_FILE, JSON.stringify(lock));
  } catch {
    /* yazma izni yoksa yalnızca bellekte tutulur */
  }
}

/** Güncel durumu (bitti / skor) kilitli listeye işler */
function withStatus(lock: LockedBoards, feed: TodayFeed): LockedBoards {
  const byId = new Map(feed.matches.map((match) => [match.id, match] as const));
  const decorate = (pick: BoardPick): BoardPick => {
    const current = byId.get(pick.match.id);
    if (!current) return pick;
    return {
      ...pick,
      status: {
        state: current.state,
        score: `${current.home.score}-${current.away.score}`,
        minute: current.minute,
      },
    };
  };
  return {
    ...lock,
    over25: lock.over25.map(decorate),
    corner75: lock.corner75.map(decorate),
    corner85: lock.corner85.map(decorate),
    corner95: lock.corner95.map(decorate),
    ht15: lock.ht15.map(decorate),
  };
}

/**
 * Günün kilitli listeleri: 2.5 üst gol (2), 7.5 / 8.5 / 9.5 üst korner (2'şer),
 * ilk yarı 1.5 üst gol (3). Gün içinde ilk kez hesaplanır, sonra değişmez.
 */
export async function getLockedBoards(): Promise<LockedBoards> {
  const feed = await getTodayFeed();
  const cached = readLock(feed.dateKey);
  if (cached && (cached.over25.length > 0 || cached.ht15.length > 0)) {
    return withStatus(cached, feed);
  }

  const pre = feed.matches.filter((match) => match.state === "pre");
  const over25 = goalLineBoard(pre, 2.5, 2);
  const corner75 = cornerLineBoard(pre, 7.5, 2, over25.map((match) => match.id));
  const corner85 = cornerLineBoard(pre, 8.5, 2, [...over25, ...corner75].map((match) => match.id));
  const corner95 = cornerLineBoard(
    pre,
    9.5,
    2,
    [...over25, ...corner75, ...corner85].map((match) => match.id),
  );
  const ht15 = firstHalfBoard(pre, 3);

  const lock: LockedBoards = {
    dateKey: feed.dateKey,
    lockedAt: new Date().toISOString(),
    over25: over25.map((match) => ({ match, status: null })),
    corner75: corner75.map((match) => ({ match, status: null })),
    corner85: corner85.map((match) => ({ match, status: null })),
    corner95: corner95.map((match) => ({ match, status: null })),
    ht15: ht15.map((row) => ({ match: row.match, status: null, reasons: row.reasons })),
  };
  writeLock(lock);
  return withStatus(lock, feed);
}

/** Kilitli listelerin en iyi seçimleri (günlük analiz özeti) */
export function dailyBest(lock: LockedBoards): BoardPick[] {
  return [lock.over25[0], lock.corner75[0], lock.corner85[0], lock.corner95[0], lock.ht15[0]].filter(
    (pick): pick is BoardPick => Boolean(pick),
  );
}
