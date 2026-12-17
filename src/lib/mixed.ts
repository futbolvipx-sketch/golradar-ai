import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import type { AnalyzedMatch } from "./types";
import {
  MIXED_LABEL,
  MIXED_LONG,
  type MixedBoard,
  type MixedMarket,
  type MixedPick,
  type MixedStats,
} from "./coupon-types";
import { fetchAllEvents, type EspnEvent } from "./espn";
import { isFriendlyLeague } from "./league-weight";

/* ==========================================================================
   KARIŞIK TAHMİNLER
   Her gün en fazla 5 maç seçilir; yalnızca maç toplamı 2.5 üst,
   ev sahibi 1.5 üst veya deplasman 1.5 üst pazarlarından EN GÜVENLİ olanı yazılır.
   Maç toplamı 1.5 üstü ve KG Var yeni seçimlerde kullanılmaz; başlamış/geçmiş kayıtlar değiştirilmez.
   Sonuçlar ESPN skorboard'undan otomatik işlenir: tuttu / tutmadı / iptal.
   Hiçbir oran uydurulmaz; isabet yüzdesi yalnız sonuçlanmış tahminlerden gelir.
   ========================================================================== */

const DATA_DIR = join(process.cwd(), ".data");
const FILE = join(DATA_DIR, "mixed.json");
/** Günlük karışık tahmin sayısı */
export const MIXED_PER_DAY = 3;
/** Bir tahminin yazılabilmesi için gereken en düşük model olasılığı */
const MIN_PROBABILITY = 0.6;
const MAX_STORE_DAYS = 60;

interface FileStore {
  version: 1;
  picks: MixedPick[];
}

let cache: FileStore | null = null;

/** Kayıt bozuksa (string/eksik alan) at — ekranı çökertmesin. */
function sanitizePick(raw: unknown): MixedPick | null {
  let value: unknown = raw;
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return null;
    }
  }
  if (!value || typeof value !== "object") return null;
  const pick = value as Partial<MixedPick>;
  if (typeof pick.id !== "string" || typeof pick.dateKey !== "string") return null;
  if (typeof pick.market !== "string" || typeof pick.label !== "string") return null;
  if (typeof pick.home !== "string" || typeof pick.away !== "string") return null;
  if (typeof pick.probability !== "number") return null;
  return {
    ...(pick as MixedPick),
    outcome: pick.outcome ?? "pending",
    actual: pick.actual ?? null,
    state: pick.state ?? "pre",
    kickoff: pick.kickoff ?? "",
    league: pick.league ?? "",
    leagueSlug: pick.leagueSlug ?? "",
    confidence: pick.confidence ?? 60,
  };
}

function readStore(): FileStore {
  if (cache) return cache;
  try {
    if (existsSync(FILE)) {
      const parsed = JSON.parse(readFileSync(FILE, "utf8")) as { version?: number; picks?: unknown[] };
      if (parsed && Array.isArray(parsed.picks)) {
        cache = {
          version: 1,
          picks: parsed.picks
            .map(sanitizePick)
            .filter((pick): pick is MixedPick => pick !== null),
        };
        return cache;
      }
    }
  } catch {
    /* ilk çalıştırma */
  }
  cache = { version: 1, picks: [] };
  return cache;
}

/** Başarı takibini sıfırlama dağıtımında yerel karışık geçmişini temizler. */
export function resetMixedStore(): void {
  cache = { version: 1, picks: [] };
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(FILE, JSON.stringify(cache), "utf8");
  } catch {
    /* PostgreSQL sıfırlaması ayrıca çalışır; disk yazımı başarısızsa yoksay. */
  }
}

function saveStore(): void {
  const data = readStore();
  const days = [...new Set(data.picks.map((pick) => pick.dateKey))].sort().slice(-MAX_STORE_DAYS);
  const keep = new Set(days);
  data.picks = data.picks.filter((pick) => keep.has(pick.dateKey));
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(FILE, JSON.stringify(data), "utf8");
  } catch {
    /* yoksay */
  }
}

/* ------------------------- olasılık hesapları ---------------------------- */

function poissonAtLeast(mean: number, minGoals: number): number {
  if (!Number.isFinite(mean) || mean <= 0) return 0;
  let cumulative = 0;
  let term = Math.exp(-mean);
  for (let k = 0; k < minGoals; k += 1) {
    if (k > 0) term *= mean / k;
    cumulative += term;
  }
  return Math.min(0.99, Math.max(0.01, 1 - cumulative));
}

/** Bir maç için pazarların model olasılıkları (Poisson, takım xG'lerinden) */
export function mixedMarketProbabilities(
  match: AnalyzedMatch,
): Record<Exclude<MixedMarket, "btts" | "over15">, number> {
  const homeGoals = Math.max(0.15, match.prediction.xgHome);
  const awayGoals = Math.max(0.15, match.prediction.xgAway);
  return {
    // Maç toplamı: iki takımın toplam golü. Yalnız 2.5 üst seçilir.
    over25: Math.min(0.97, Math.max(0.03, match.goalProb.over25)),
    // Taraf golü: ilgili takımın en az 2 gol bulma olasılığı.
    home15: poissonAtLeast(homeGoals, 2),
    away15: poissonAtLeast(awayGoals, 2),
  };
}

interface Scored {
  match: AnalyzedMatch;
  market: MixedMarket;
  probability: number;
}

/** Günün karışık tahminleri: maç başına en güvenli pazar, farklı pazar tercih edilir. */
export function selectMixedPicks(matches: AnalyzedMatch[], limit = MIXED_PER_DAY): Scored[] {
  const candidates: Scored[] = [];
  const fallback: Scored[] = [];
  for (const match of matches) {
    if (match.state !== "pre") continue;
    if (isFriendlyLeague(match.league)) continue;
    const probabilities = mixedMarketProbabilities(match);
    let best: { market: MixedMarket; probability: number } | null = null;
    for (const market of Object.keys(probabilities) as Array<Exclude<MixedMarket, "btts" | "over15">>) {
      const probability = probabilities[market];
      if (!best || probability > best.probability) best = { market, probability };
    }
    if (!best) continue;
    const scored: Scored = { match, market: best.market, probability: best.probability };
    // Eşiği geçenler önce; yetmezse en iyilerle tamamlanır (olasılık olduğu gibi yazılır).
    if (best.probability >= MIN_PROBABILITY) candidates.push(scored);
    else fallback.push(scored);
  }

  candidates.sort((a, b) => b.probability - a.probability);
  fallback.sort((a, b) => b.probability - a.probability);

  const chosen: Scored[] = [];
  const used = new Map<MixedMarket, number>();
  // Pazar çeşitliliği: aynı pazardan en fazla 2 (mümkün olduğunca farklı pazarlar).
  for (const item of candidates) {
    if (chosen.length >= limit) break;
    const count = used.get(item.market) ?? 0;
    if (count >= 2) continue;
    used.set(item.market, count + 1);
    chosen.push(item);
  }
  for (const item of candidates) {
    if (chosen.length >= limit) break;
    if (chosen.includes(item)) continue;
    used.set(item.market, (used.get(item.market) ?? 0) + 1);
    chosen.push(item);
  }
  for (const item of fallback) {
    if (chosen.length >= limit) break;
    chosen.push(item);
  }
  return chosen.slice(0, limit);
}

function makePick(item: Scored, dateKey: string): MixedPick {
  const { match, market } = item;
  return {
    id: `X-${dateKey}-${match.id}-${market}`,
    dateKey,
    matchId: match.id,
    leagueSlug: match.league.slug,
    league: `${match.league.flag} ${match.league.shortName}`,
    home: match.home.shortName,
    away: match.away.shortName,
    homeLogo: match.home.logo || undefined,
    awayLogo: match.away.logo || undefined,
    kickoff: match.kickoff,
    market,
    label: MIXED_LABEL[market],
    probability: Math.round(item.probability * 1000) / 1000,
    confidence: Math.round(
      Math.min(96, item.probability * 100 * 0.75 + match.prediction.confidence * 0.25),
    ),
    outcome: "pending",
    actual: null,
    state: "pre",
    createdAt: new Date().toISOString(),
  };
}

/* ----------------------------- notlama ---------------------------------- */

function parseScore(event: EspnEvent): { home: number; away: number } | null {
  const home = Number.parseInt(event.home.score ?? "", 10);
  const away = Number.parseInt(event.away.score ?? "", 10);
  if (!Number.isFinite(home) || !Number.isFinite(away)) return null;
  return { home, away };
}

function gradeAgainst(market: MixedMarket, score: { home: number; away: number }): "hit" | "miss" {
  switch (market) {
    case "over25":
      return score.home + score.away > 2.5 ? "hit" : "miss";
    case "over15":
      return score.home + score.away > 1.5 ? "hit" : "miss";
    case "btts":
      return score.home > 0 && score.away > 0 ? "hit" : "miss";
    case "home15":
      return score.home >= 2 ? "hit" : "miss";
    case "away15":
      return score.away >= 2 ? "hit" : "miss";
    default:
      return "miss";
  }
}

function isCancelledDetail(detail: string): boolean {
  return /postpon|cancel|abandon|suspend|ertelen/i.test(detail);
}

async function eventsForDate(dateKey: string): Promise<Map<string, EspnEvent>> {
  const events = await fetchAllEvents(dateKey).catch(() => [] as EspnEvent[]);
  return new Map(events.map((event) => [event.id, event]));
}

export interface MixedTickResult {
  created: number;
  graded: number;
}

/**
 * Günün karışık tahminlerini kurar (günde tek sefer) ve bekleyenleri notlar.
 */
export async function runMixedTick(
  dateKey: string,
  matches: AnalyzedMatch[],
): Promise<MixedTickResult> {
  const data = readStore();
  let created = 0;
  let graded = 0;

  const todays = data.picks.filter((pick) => pick.dateKey === dateKey);
  // Gün 3 tahmine tamamlanır (aynı maç iki kez yazılmaz).
  const needed = MIXED_PER_DAY - todays.length;
  if (needed > 0) {
    const existing = new Set(todays.map((pick) => pick.matchId));
    const pool = matches.filter((match) => !existing.has(match.id));
    const picks = selectMixedPicks(pool, needed).map((item) => makePick(item, dateKey));
    if (picks.length > 0) {
      data.picks.push(...picks);
      created = picks.length;
    }
  }

  // Bekleyenleri tarih tarih notla (her gün için tek skorboard isteği).
  const pending = data.picks.filter((pick) => pick.outcome === "pending");
  const dates = [...new Set(pending.map((pick) => pick.dateKey))];
  for (const date of dates) {
    const events = await eventsForDate(date);
    for (const pick of pending) {
      if (pick.dateKey !== date) continue;
      const event = events.get(pick.matchId);
      if (!event) continue;
      pick.state = event.state;
      if (isCancelledDetail(event.statusDetail)) {
        pick.outcome = "void";
        graded += 1;
        continue;
      }
      if (event.state !== "post") continue;
      const score = parseScore(event);
      if (!score) continue;
      pick.actual = `${score.home}-${score.away}`;
      pick.outcome = gradeAgainst(pick.market, score);
      graded += 1;
    }
  }

  if (created > 0 || graded > 0) {
    saveStore();
    void persistMixedPicks(readStore().picks).catch(() => undefined);
  }
  return { created, graded };
}

/** Sunucu yeniden başladığında dosya boşsa tahminleri veritabanından geri yükle. */
export async function hydrateMixedFromDb(): Promise<number> {
  const data = readStore();
  if (data.picks.length > 0) return 0;
  const restored = await loadMixedPicks().catch(() => [] as MixedPick[]);
  if (restored.length === 0) return 0;
  const seen = new Set(data.picks.map((pick) => pick.id));
  for (const pick of restored) if (!seen.has(pick.id)) data.picks.push(pick);
  saveStore();
  return restored.length;
}

/* ------------------------------ rapor ----------------------------------- */

export function mixedStats(picks: MixedPick[]): MixedStats {
  const settled = picks.filter((pick) => pick.outcome === "hit" || pick.outcome === "miss");
  const hits = settled.filter((pick) => pick.outcome === "hit").length;
  const dates = settled.map((pick) => pick.dateKey).sort();
  return {
    settled: settled.length,
    hits,
    misses: settled.length - hits,
    rate: settled.length > 0 ? hits / settled.length : null,
    firstDate: dates[0] ?? null,
    lastDate: dates[dates.length - 1] ?? null,
  };
}

/** Son N günün karışık tahminleri: bugün + geçmiş + gerçek isabet oranı */
export function getMixedBoard(days = 15, todayKey?: string, matches: AnalyzedMatch[] = []): MixedBoard {
  const data = readStore();
  const matchById = new Map(matches.map((match) => [match.id, match]));
  const today = todayKey ?? istanbulKey(new Date());

  // Bugünün henüz başlamamış tahminlerini yeni pazar havuzuna göre yeniden sırala:
  // maç toplamı 2.5 üst veya ev/dep 1.5 üst. Başlayan/geçmiş tahminlere dokunulmaz.
  let migrated = false;
  const now = Date.now();
  for (const pick of data.picks) {
    if (pick.dateKey !== today || pick.outcome !== "pending" || pick.state !== "pre") continue;
    const kickoffAt = Date.parse(pick.kickoff);
    const match = matchById.get(pick.matchId);
    if (!match || match.state !== "pre" || !Number.isFinite(kickoffAt) || kickoffAt <= now) continue;
    const probabilities = mixedMarketProbabilities(match);
    const options = Object.entries(probabilities) as Array<[Exclude<MixedMarket, "btts" | "over15">, number]>;
    const [market, probability] = options.reduce((best, item) => (item[1] > best[1] ? item : best));
    pick.market = market;
    pick.label = MIXED_LABEL[market];
    pick.probability = Math.round(probability * 1000) / 1000;
    pick.confidence = Math.round(
      Math.min(96, probability * 100 * 0.75 + match.prediction.confidence * 0.25),
    );
    migrated = true;
  }
  if (migrated) {
    saveStore();
    void persistMixedPicks(data.picks).catch(() => undefined);
  }
  const sorted = data.picks.filter((pick) => Boolean(pick?.dateKey)).sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? 1 : -1;
    return (a.kickoff ?? "") < (b.kickoff ?? "") ? -1 : 1;
  });
  const withClock = (pick: MixedPick): MixedPick => {
    const match = matchById.get(pick.matchId);
    return {
      ...pick,
      kickoffTime: kickoffClock(pick.kickoff),
      // Eski JSON/DB kayıtlarında logo yoksa bugünün ESPN fikstüründen tamamla.
      homeLogo: pick.homeLogo || match?.home.logo || undefined,
      awayLogo: pick.awayLogo || match?.away.logo || undefined,
      league: match ? `${match.league.flag} ${match.league.name}` : pick.league,
    };
  };
  const todayPicks = sorted.filter((pick) => pick.dateKey === today).map(withClock);
  const window = sorted
    .filter((pick) => pick.dateKey !== today)
    .slice(0, days * MIXED_PER_DAY)
    .map(withClock);
  return {
    today: todayPicks,
    history: window,
    stats: mixedStats(sorted),
  };
}

/** ISO başlama zamanı → İstanbul saati ("22:00") */
export function kickoffClock(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("tr-TR", {
    timeZone: "Europe/Istanbul",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

function istanbulKey(date: Date): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Istanbul",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  })
    .format(date)
    .replaceAll("-", "");
}

export function mixedPickReason(pickQuery: MixedPick): string {
  return `${pickQuery.home} - ${pickQuery.away} · ${MIXED_LONG[pickQuery.market]} · model %${Math.round(
    pickQuery.probability * 100,
  )}`;
}

/* --------------------------- veritabanı ---------------------------------- */

async function persistMixedPicks(picks: MixedPick[]): Promise<number> {
  const { getDb } = await import("./db");
  const sql = await getDb();
  if (!sql) return 0;
  let written = 0;
  for (const pick of picks.slice(-400)) {
    try {
      await sql`
        insert into gr_mixed_picks (id, date_key, market, probability, outcome, payload, updated_at)
        values (
          ${pick.id}::text, ${pick.dateKey}::text, ${pick.market}::text,
          ${pick.probability}::real, ${pick.outcome}::text, ${JSON.stringify(pick)}::jsonb, now()
        )
        on conflict (id) do update set
          outcome = excluded.outcome,
          probability = excluded.probability,
          payload = excluded.payload,
          updated_at = now()
      `;
      written += 1;
    } catch {
      /* yoksay */
    }
  }
  return written;
}

async function loadMixedPicks(): Promise<MixedPick[]> {
  const { getDb } = await import("./db");
  const sql = await getDb();
  if (!sql) return [];
  try {
    const rows = await sql<{ payload: unknown }[]>`
      select payload from gr_mixed_picks order by date_key desc limit 600
    `;
    return rows
      .map((row) => sanitizePick(row.payload))
      .filter((pick): pick is MixedPick => pick !== null);
  } catch {
    return [];
  }
}
