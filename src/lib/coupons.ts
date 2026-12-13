import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import {
  fetchAllEvents,
  fetchMatchSummary,
  fetchTeamStats,
  istanbulDateKey,
  type EspnEvent,
  type TeamSeasonStats,
} from "./espn";
import { getTodayFeed } from "./feed";
import type { AnalyzedMatch } from "./types";

/* ==========================================================================
   PolatTips — 3 saatlik kupon motoru
   Gerçek ESPN verisi + model çıktıları. Sahte maç/istatistik üretilmez.
   ========================================================================== */

export type SelectionType = "over25" | "corner75" | "corner85" | "corner95" | "ht15";

export const SELECTION_TYPES: SelectionType[] = ["over25", "corner75", "corner85", "corner95", "ht15"];

export const SELECTION_LABEL: Record<SelectionType, string> = {
  over25: "2.5 Üst Gol",
  corner75: "7.5 Üst Korner",
  corner85: "8.5 Üst Korner",
  corner95: "9.5 Üst Korner",
  ht15: "İY 1.5 Üst Gol",
};

export const SELECTION_SHORT: Record<SelectionType, string> = {
  over25: "2.5 Üst",
  corner75: "Korner 7.5 Üst",
  corner85: "Korner 8.5 Üst",
  corner95: "Korner 9.5 Üst",
  ht15: "İY 1.5 Üst",
};

export interface Period {
  index: number;
  startHour: number;
  label: string;
}

/** Türkiye saatine göre 3 saatlik analiz dönemleri */
export const PERIODS: Period[] = [
  { index: 0, startHour: 0, label: "00:00 – 03:00" },
  { index: 1, startHour: 3, label: "03:00 – 06:00" },
  { index: 2, startHour: 6, label: "06:00 – 09:00" },
  { index: 3, startHour: 9, label: "09:00 – 12:00" },
  { index: 4, startHour: 12, label: "12:00 – 15:00" },
  { index: 5, startHour: 15, label: "15:00 – 18:00" },
  { index: 6, startHour: 18, label: "18:00 – 21:00" },
  { index: 7, startHour: 21, label: "21:00 – 00:00" },
];

const ISTANBUL_PARTS = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Istanbul",
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
});

/** ISO zamanının Türkiye saatindeki saati (0-23) */
export function istanbulHour(iso: string): number {
  const parts = ISTANBUL_PARTS.formatToParts(new Date(iso));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  return Number.isFinite(hour) ? hour % 24 : 0;
}

export function istanbulMinutes(iso: string): number {
  const parts = ISTANBUL_PARTS.formatToParts(new Date(iso));
  const hour = Number(parts.find((part) => part.type === "hour")?.value ?? "0");
  const minute = Number(parts.find((part) => part.type === "minute")?.value ?? "0");
  return (hour % 24) * 60 + minute;
}

export function periodIndexOf(iso: string): number {
  return Math.floor(istanbulHour(iso) / 3);
}

export function periodOf(iso: string): Period {
  return PERIODS[periodIndexOf(iso)] ?? PERIODS[0]!;
}

/* ------------------------------- tipler ---------------------------------- */

export type RiskLevel = "Düşük" | "Orta" | "Yüksek";
export type SelectionOutcome = "pending" | "hit" | "miss" | "void";
export type CouponStatus = "new" | "started" | "completed";
export type CouponResult = "pending" | "won" | "lost" | "void";

export interface CouponSelection {
  matchId: string;
  leagueSlug: string;
  home: string;
  away: string;
  league: string;
  kickoff: string;
  type: SelectionType;
  label: string;
  /** 0-1 arası tahmini gerçekleşme olasılığı */
  probability: number;
  /** 0-100 güven seviyesi */
  confidence: number;
  risk: RiskLevel;
  analysis: string;
  /** Değerlendirme */
  outcome: SelectionOutcome;
  /** Gerçekleşen sonuç metni (ör. "3 gol", "11 korner", "İY 1 gol") */
  actual: string | null;
  state: "pre" | "in" | "post";
  minute: number | null;
  score: string | null;
}

export interface Coupon {
  id: string;
  number: number;
  dateKey: string;
  periodIndex: number;
  periodLabel: string;
  createdAt: string;
  manualStartAt: string | null;
  selections: CouponSelection[];
  status: CouponStatus;
  result: CouponResult;
  reason: string | null;
  /** Kuponun birleşik olasılığı (seçimlerin çarpımı) */
  probability: number;
}

export interface NotificationItem {
  id: string;
  kind: "new" | "started" | "result";
  title: string;
  body: string;
  at: string;
  couponId: string;
}

interface Store {
  version: 1;
  days: Record<string, Coupon[]>;
  notifications: NotificationItem[];
}

/* ------------------------------ depolama --------------------------------- */

const DATA_DIR = join(process.cwd(), ".data");
const STORE_FILE = join(DATA_DIR, "coupons.json");
const KEEP_DAYS = 45;

let store: Store | null = null;

function loadStore(): Store {
  if (store) return store;
  try {
    const raw = readFileSync(STORE_FILE, "utf8");
    const parsed = JSON.parse(raw) as Store;
    if (parsed && parsed.days && Array.isArray(parsed.notifications)) {
      store = parsed;
      return store;
    }
  } catch {
    /* ilk çalıştırma */
  }
  store = { version: 1, days: {}, notifications: [] };
  return store;
}

function saveStore(): void {
  if (!store) return;
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    const keys = Object.keys(store.days).sort();
    while (keys.length > KEEP_DAYS) {
      const oldest = keys.shift();
      if (oldest) delete store.days[oldest];
    }
    store.notifications = store.notifications.slice(-120);
    writeFileSync(STORE_FILE, JSON.stringify(store));
  } catch {
    /* disk yazılamıyorsa bellek içi veri kullanılır */
  }
}

function pushNotification(item: Omit<NotificationItem, "id" | "at">): void {
  const data = loadStore();
  const id = `${item.kind}-${item.couponId}-${Date.now()}`;
  data.notifications.push({ ...item, id, at: new Date().toISOString() });
}

/* --------------------------- seçim hesaplama ------------------------------ */

/** Poisson: P(X > line) */
function poissonOver(lambda: number, line: number): number {
  const k = Math.floor(line);
  let cumulative = 0;
  let term = Math.exp(-lambda);
  for (let i = 0; i <= k; i += 1) {
    if (i > 0) term *= lambda / i;
    cumulative += term;
  }
  return Math.min(0.99, Math.max(0.01, 1 - cumulative));
}

/**
 * Gerçek sezon korner verisiyle beklenen korner: takımların kazandığı/verdiği
 * korner ortalamaları + maç başına şut hacmi düzeltmesi, model tabanıyla harmanlanır.
 */
function expectedCorners(
  match: AnalyzedMatch,
  homeStats: TeamSeasonStats | null,
  awayStats: TeamSeasonStats | null,
): { expected: number; usedRealData: boolean } {
  if (!homeStats || !awayStats || homeStats.played < 3 || awayStats.played < 3) {
    return { expected: match.cornerEstimate, usedRealData: false };
  }
  const played = homeStats.played + awayStats.played;
  const homeFor = homeStats.cornersWon / homeStats.played;
  const homeAgainst = homeStats.cornersLost / homeStats.played;
  const awayFor = awayStats.cornersWon / awayStats.played;
  const awayAgainst = awayStats.cornersLost / awayStats.played;
  const fromTeams = (homeFor + awayAgainst) / 2 + (awayFor + homeAgainst) / 2;
  const shotsPerMatch = (homeStats.shots + awayStats.shots) / Math.max(1, played);
  const factor = Math.min(1.14, Math.max(0.9, 1 + (shotsPerMatch - 22) * 0.007));
  const expected = ((fromTeams * 0.72 + match.cornerEstimate * 0.28) * factor);
  return { expected: Math.round(expected * 2) / 2, usedRealData: true };
}

interface Candidate {
  type: SelectionType;
  probability: number;
  confidence: number;
  analysis: string;
  quality: number;
}

function riskOf(type: SelectionType, probability: number): RiskLevel {
  const low = type === "ht15" ? 0.55 : 0.78;
  const mid = type === "ht15" ? 0.46 : 0.66;
  if (probability >= low) return "Düşük";
  if (probability >= mid) return "Orta";
  return "Yüksek";
}

/** Takımın son 5 maçından gerçek gol/korner eğilimi */
function recentEvidence(match: AnalyzedMatch, homeForm: RecentLike, awayForm: RecentLike): string | null {
  if (homeForm.played === 0 && awayForm.played === 0) return null;
  const totals = [homeForm, awayForm].filter((form) => form.played > 0);
  if (totals.length === 0) return null;
  const avgFor =
    totals.reduce((sum, form) => sum + form.goalsFor / form.played, 0) / totals.length;
  const avgAgainst =
    totals.reduce((sum, form) => sum + form.goalsAgainst / form.played, 0) / totals.length;
  const over25Rate =
    totals.reduce((sum, form) => sum + form.over25 / form.played, 0) / totals.length;
  return `son 5 maçta ${avgFor.toFixed(1)} gol atıp ${avgAgainst.toFixed(
    1,
  )} yiyorlar, maçlarının %${Math.round(over25Rate * 100)}'inde 2.5 üst geldi (${match.home.shortName} ${
    homeForm.scores.join(", ") || "—"
  } · ${match.away.shortName} ${awayForm.scores.join(", ") || "—"})`;
}

interface RecentLike {
  played: number;
  goalsFor: number;
  goalsAgainst: number;
  over25: number;
  scores: string[];
}

const EMPTY_RECENT: RecentLike = { played: 0, goalsFor: 0, goalsAgainst: 0, over25: 0, scores: [] };

/** Bir maçın en güçlü, istatistiksel olarak desteklenen bahis seçeneği */
function bestSelection(
  match: AnalyzedMatch,
  homeForm: RecentLike,
  awayForm: RecentLike,
  homeStats: TeamSeasonStats | null,
  awayStats: TeamSeasonStats | null,
): Candidate {
  const candidates: Candidate[] = [];
  const evidence = recentEvidence(match, homeForm, awayForm);
  const formOver25 =
    homeForm.played + awayForm.played > 0
      ? ((homeForm.over25 + awayForm.over25) / Math.max(1, homeForm.played + awayForm.played))
      : null;

  // 1) 2.5 üst gol — model + piyasa + son 5 maç
  const over25Base = match.goalProb.over25;
  const over25Prob =
    formOver25 === null ? over25Base : Math.min(0.92, over25Base * 0.78 + formOver25 * 0.22);
  candidates.push({
    type: "over25",
    probability: over25Prob,
    confidence: Math.round(
      Math.min(96, over25Prob * 100 * 0.7 + match.prediction.confidence * 0.3),
    ),
    quality:
      100 - Math.abs(over25Prob - 0.68) * 180 + over25Prob * 8 + (match.odds ? 5 : 0) + (formOver25 !== null ? 4 : 0),
    analysis: `Model 2.5 üst olasılığı %${Math.round(over25Base * 100)}${
      match.odds ? `, piyasa (${match.odds.provider}) toplam ${match.odds.totalLine} çizgisinde üstü %${Math.round(match.odds.over * 100)} görüyor` : ""
    }. Toplam xG ${(match.prediction.xgHome + match.prediction.xgAway).toFixed(2)}${
      evidence ? `; ${evidence}` : ""
    }.`,
  });

  // 2) korner hatları — gerçek sezon korner verisi + şut hacmi
  const statsHome = homeStats ?? match.teamStats?.home ?? null;
  const statsAway = awayStats ?? match.teamStats?.away ?? null;
  const cornerModel = expectedCorners(match, statsHome, statsAway);
  const cornerDetail = `Beklenen korner ${cornerModel.expected.toFixed(1)}${
    cornerModel.usedRealData && statsHome && statsAway
      ? `; ${match.home.shortName} maç başına ${(statsHome.cornersWon / Math.max(1, statsHome.played)).toFixed(
          1,
        )} korner kazanıyor, ${match.away.shortName} ${(statsAway.cornersLost / Math.max(1, statsAway.played)).toFixed(
          1,
        )} veriyor (maç başına şut ${((statsHome.shots + statsAway.shots) / Math.max(1, statsHome.played + statsAway.played)).toFixed(1)})`
      : " (sezon takım verisi alınamadı, model tabanı kullanıldı)"
  }`;

  for (const line of [7.5, 8.5, 9.5] as const) {
    const probability = poissonOver(cornerModel.expected, line);
    // En iyi hat: olasılığı %78 civarında olan (ne bariz ne riskli)
    const valueScore = 100 - Math.abs(probability - 0.78) * 220;
    candidates.push({
      type: (line === 7.5 ? "corner75" : line === 8.5 ? "corner85" : "corner95") as SelectionType,
      probability,
      confidence: Math.round(Math.min(95, probability * 100 * 0.7 + match.cornerScore * 0.3)),
      quality: valueScore + probability * 10 + (cornerModel.usedRealData ? 6 : 0),
      analysis: `Korner modeli ${line} üst için %${Math.round(probability * 100)} veriyor. ${cornerDetail}.`,
    });
  }

  // 3) İY 1.5 üst gol — ilk yarı beklentisi
  const htProb = match.firstHalf.over15;
  candidates.push({
    type: "ht15",
    probability: htProb,
    confidence: Math.round(Math.min(92, htProb * 100 * 0.75 + match.prediction.confidence * 0.25)),
    quality: 100 - Math.abs(htProb - 0.45) * 170 + htProb * 8 + 2,
    analysis: `İlk yarı gol beklentisi ${match.firstHalf.lambda.toFixed(2)} → ilk yarıda 2+ gol (1.5 üst) olasılığı %${Math.round(
      htProb * 100,
    )}. Maç geneli 2.5 üst %${Math.round(match.goalProb.over25 * 100)}, toplam xG ${(
      match.prediction.xgHome + match.prediction.xgAway
    ).toFixed(2)}${evidence ? `; ${evidence}` : ""}.`,
  });

  return candidates.sort((a, b) => b.quality - a.quality)[0] as Candidate;
}

function selectionThreshold(type: SelectionType): number {
  if (type === "over25") return 0.6;
  if (type === "ht15") return 0.38;
  return 0.62;
}

/* --------------------------- kupon üretimi ------------------------------- */

function couponId(dateKey: string, periodIndex: number): string {
  return `K-${dateKey}-P${periodIndex + 1}`;
}

function isCancelled(statusDetail: string): boolean {
  return /postpon|cancel|abandon|suspend|delayed|ertelen/i.test(statusDetail);
}

async function summaryFor(match: AnalyzedMatch) {
  return fetchMatchSummary(match.league.slug, match.id, 21_600);
}

/** Bir dönem için en güvenilir 2-3 maçı seçip kupon üretir */
async function buildCoupon(
  feedMatches: AnalyzedMatch[],
  period: Period,
  dateKey: string,
  number: number,
): Promise<Coupon | null> {
  const periodMatches = feedMatches.filter(
    (match) => match.state === "pre" && periodIndexOf(match.kickoff) === period.index,
  );
  if (periodMatches.length === 0) return null;

  // Ucuz ön eleme: model olasılıkları yüksek ilk 8 maç
  const prefiltered = [...periodMatches]
    .sort(
      (a, b) =>
        Math.max(b.goalProb.over25, b.firstHalf.over15, ...b.cornerLines.map((line) => line.probability)) -
        Math.max(a.goalProb.over25, a.firstHalf.over15, ...a.cornerLines.map((line) => line.probability)),
    )
    .slice(0, 8);

  const evaluated: { match: AnalyzedMatch; candidate: Candidate }[] = [];
  for (let i = 0; i < prefiltered.length; i += 4) {
    const chunk = prefiltered.slice(i, i + 4);
    const results = await Promise.all(
      chunk.map(async (match) => {
        const summary = await summaryFor(match);
        const homeForm = summary?.lastFive.home ?? EMPTY_RECENT;
        const awayForm = summary?.lastFive.away ?? EMPTY_RECENT;
        let homeStats = match.teamStats?.home ?? null;
        let awayStats = match.teamStats?.away ?? null;
        if (!homeStats || !awayStats) {
          const season = Number(match.kickoff.slice(0, 4));
          const [hs, as] = await Promise.all([
            homeStats ?? fetchTeamStats(match.league.slug, match.home.id, season),
            awayStats ?? fetchTeamStats(match.league.slug, match.away.id, season),
          ]);
          homeStats = hs;
          awayStats = as;
        }
        return { match, candidate: bestSelection(match, homeForm, awayForm, homeStats, awayStats) };
      }),
    );
    evaluated.push(...results);
  }

  const qualified = evaluated
    .filter(
      (item) =>
        item.candidate.quality >= 60 &&
        item.candidate.probability >= selectionThreshold(item.candidate.type),
    )
    .sort((a, b) => b.candidate.quality - a.candidate.quality);

  if (qualified.length < 2) return null;

  const chosen: { match: AnalyzedMatch; candidate: Candidate }[] = [];
  const typeCount = new Map<SelectionType, number>();
  for (const item of qualified) {
    const used = typeCount.get(item.candidate.type) ?? 0;
    if (used >= 2) continue; // aynı bahis türünden en fazla 2 seçim
    chosen.push(item);
    typeCount.set(item.candidate.type, used + 1);
    if (chosen.length === 3) break;
  }
  if (chosen.length < 2) return null;
  const couponProbability = chosen.reduce((acc, item) => acc * item.candidate.probability, 1);

  const selections: CouponSelection[] = chosen.map((item) => ({
    matchId: item.match.id,
    leagueSlug: item.match.league.slug,
    home: item.match.home.shortName,
    away: item.match.away.shortName,
    league: `${item.match.league.flag} ${item.match.league.shortName}`,
    kickoff: item.match.kickoff,
    type: item.candidate.type,
    label: SELECTION_LABEL[item.candidate.type],
    probability: Math.round(item.candidate.probability * 1000) / 1000,
    confidence: item.candidate.confidence,
    risk: riskOf(item.candidate.type, item.candidate.probability),
    analysis: item.candidate.analysis,
    outcome: "pending",
    actual: null,
    state: item.match.state,
    minute: item.match.minute,
    score: null,
  }));

  return {
    id: couponId(dateKey, period.index),
    number,
    dateKey,
    periodIndex: period.index,
    periodLabel: period.label,
    createdAt: new Date().toISOString(),
    manualStartAt: null,
    selections,
    status: "new",
    result: "pending",
    reason: null,
    probability: Math.round(couponProbability * 1000) / 1000,
  };
}

/**
 * Günün kuponlarını üretir. Bir dönemin kuponu, dönem başlamadan en fazla 3 saat önce
 * oluşturulur; dönemde yeterli güvenilirlikte 2 maç yoksa kupon üretilmez.
 */
async function ensureDayCoupons(dateKey: string, matches: AnalyzedMatch[], force: boolean): Promise<number> {
  const data = loadStore();
  const coupons = data.days[dateKey] ?? [];
  const existing = new Set(coupons.map((coupon) => coupon.periodIndex));
  const now = Date.now();
  const dayStart = new Date(`${dateKey.slice(0, 4)}-${dateKey.slice(4, 6)}-${dateKey.slice(6, 8)}T00:00:00+03:00`).getTime();
  let created = 0;

  for (const period of PERIODS) {
    if (existing.has(period.index)) continue;
    const periodStart = dayStart + period.startHour * 3600_000;
    if (!force && now < periodStart - 3 * 3600_000) continue;
    if (!force && now > periodStart + 3 * 3600_000) continue;

    const coupon = await buildCoupon(matches, period, dateKey, coupons.length + 1);
    if (coupon) {
      coupons.push(coupon);
      existing.add(period.index);
      created += 1;
      pushNotification({
        kind: "new",
        couponId: coupon.id,
        title: `Yeni kupon · ${coupon.periodLabel}`,
        body: coupon.selections
          .map((selection) => `${selection.home}-${selection.away} ${selection.label}`)
          .join(" · "),
      });
    }
  }

  if (coupons.length > 0) {
    data.days[dateKey] = coupons.sort((a, b) => a.periodIndex - b.periodIndex);
  }
  return created;
}

/* ------------------------------ değerlendirme ---------------------------- */

interface MatchFacts {
  state: "pre" | "in" | "post";
  minute: number | null;
  homeScore: number;
  awayScore: number;
  statusDetail: string;
}

async function factsFor(
  selection: CouponSelection,
  dateKey: string,
  todayFeedIndex: Map<string, MatchFacts>,
  cache: Map<string, Map<string, MatchFacts>>,
): Promise<MatchFacts | null> {
  const today = todayFeedIndex.get(selection.matchId);
  if (today) return today;

  let dayIndex = cache.get(dateKey);
  if (!dayIndex) {
    const events: EspnEvent[] = await fetchAllEvents(dateKey);
    dayIndex = new Map(
      events.map((event) => [
        event.id,
        {
          state: event.state,
          minute: null,
          homeScore: Number.parseInt(event.home.score, 10) || 0,
          awayScore: Number.parseInt(event.away.score, 10) || 0,
          statusDetail: event.statusDetail ?? "",
        } satisfies MatchFacts,
      ]),
    );
    cache.set(dateKey, dayIndex);
  }
  return dayIndex.get(selection.matchId) ?? null;
}

/** Tamamlanan maçların gerçek verileriyle seçimi notlar */
async function gradeSelection(
  selection: CouponSelection,
  dateKey: string,
  todayIndex: Map<string, MatchFacts>,
  cache: Map<string, Map<string, MatchFacts>>,
): Promise<{ changed: boolean }> {
  const facts = await factsFor(selection, dateKey, todayIndex, cache);
  if (!facts) return { changed: false };

  const changed =
    selection.state !== facts.state ||
    selection.score !== `${facts.homeScore}-${facts.awayScore}` ||
    selection.minute !== facts.minute;

  selection.state = facts.state;
  selection.minute = facts.minute;
  selection.score = `${facts.homeScore}-${facts.awayScore}`;

  if (facts.state !== "post") return { changed };

  if (isCancelled(facts.statusDetail)) {
    selection.outcome = "void";
    selection.actual = "Maç ertelendi / iptal";
    return { changed: true };
  }

  const totalGoals = facts.homeScore + facts.awayScore;

  if (selection.type === "over25") {
    selection.outcome = totalGoals > 2.5 ? "hit" : "miss";
    selection.actual = `${totalGoals} gol`;
    return { changed: true };
  }

  const summary = await fetchMatchSummary(selection.leagueSlug, selection.matchId, 86_400);
  if (!summary) {
    selection.outcome = "void";
    selection.actual = "Veri alınamadı";
    return { changed: true };
  }

  if (selection.type === "ht15") {
    const firstHalfGoals = summary.events.filter((event) => {
      if (!/goal/i.test(event.type)) return false;
      const minute = Number.parseInt(event.clock.replace(/[^0-9]/g, "").slice(0, 2) || "0", 10);
      // "45'+2'" → 45, "90'+4'" → 90
      const base = Number.parseInt(event.clock.split("+")[0]?.replace(/[^0-9]/g, "") || "0", 10);
      return (Number.isFinite(base) ? base : minute) <= 45;
    }).length;
    selection.outcome = firstHalfGoals > 1.5 ? "hit" : "miss";
    selection.actual = `İY ${firstHalfGoals} gol`;
    return { changed: true };
  }

  const homeCorners = summary.homeStats.corners;
  const awayCorners = summary.awayStats.corners;
  if (homeCorners === null || awayCorners === null) {
    selection.outcome = "void";
    selection.actual = "Korner verisi yok";
    return { changed: true };
  }
  const totalCorners = homeCorners + awayCorners;
  const line = selection.type === "corner75" ? 7.5 : selection.type === "corner85" ? 8.5 : 9.5;
  selection.outcome = totalCorners > line ? "hit" : "miss";
  selection.actual = `${totalCorners} korner`;
  return { changed: true };
}

function evaluateCoupon(coupon: Coupon): void {
  const outcomes = coupon.selections.map((selection) => selection.outcome);
  const anyPending = outcomes.includes("pending");
  const allVoid = outcomes.every((outcome) => outcome === "void");
  const anyMiss = outcomes.includes("miss");
  const allSettled = coupon.selections.every((selection) => selection.state === "post");

  // durum
  if (coupon.manualStartAt) coupon.status = allSettled ? "completed" : "started";
  else if (allSettled) coupon.status = "completed";
  else if (coupon.selections.some((selection) => selection.state !== "pre")) coupon.status = "started";
  else coupon.status = "new";

  // sonuç
  if (allVoid) coupon.result = "void";
  else if (anyMiss) coupon.result = "lost";
  else if (anyPending) coupon.result = "pending";
  else coupon.result = "won";

  if (coupon.result === "won") {
    coupon.reason = "Kupondaki bütün seçimler gerçekleşti.";
  } else if (coupon.result === "lost") {
    const missed = coupon.selections
      .filter((selection) => selection.outcome === "miss")
      .map((selection) => `${selection.home}-${selection.away} (${selection.label}: ${selection.actual ?? "—"})`);
    coupon.reason = `Gerçekleşmeyen seçim: ${missed.join(", ")}.`;
  } else if (coupon.result === "void") {
    coupon.reason = "Maçlar iptal/ertelendi ya da veri alınamadı; kupon değerlendirilemedi.";
  } else if (coupon.status === "started") {
    const pending = coupon.selections.filter((selection) => selection.outcome === "pending").length;
    coupon.reason = `${pending} seçim devam ediyor.`;
  } else {
    coupon.reason = "Maçlar başlamadı.";
  }
}

/* --------------------------------- tick ---------------------------------- */

let running: Promise<TickResult> | null = null;

export interface TickResult {
  ok: boolean;
  at: string;
  created: number;
  updated: number;
  finished: number;
}

export function runCouponTick(force = false): Promise<TickResult> {
  if (running) return running;
  running = (async (): Promise<TickResult> => {
    const feed = await getTodayFeed();
    const dateKey = feed.dateKey;
    const before = new Set(
      Object.values(loadStore().days)
        .flat()
        .filter((coupon) => coupon.status === "completed")
        .map((coupon) => coupon.id),
    );

    const created = await ensureDayCoupons(dateKey, feed.matches, force);

    const todayIndex = new Map<string, MatchFacts>(
      feed.matches.map((match) => [
        match.id,
        {
          state: match.state,
          minute: match.minute,
          homeScore: match.home.score,
          awayScore: match.away.score,
          statusDetail: match.statusDetail,
        } satisfies MatchFacts,
      ]),
    );

    const data = loadStore();
    const dayCache = new Map<string, Map<string, MatchFacts>>();
    let updated = 0;

    for (const [day, coupons] of Object.entries(data.days)) {
      for (const coupon of coupons) {
        const beforeStatus = coupon.status;
        const beforeResult = coupon.result;
        for (const selection of coupon.selections) {
          if (selection.outcome !== "pending") {
            // yalnızca canlı durum bilgisini tazele
            const facts = await factsFor(selection, day, todayIndex, dayCache);
            if (facts) {
              selection.state = facts.state;
              selection.minute = facts.minute;
              selection.score = `${facts.homeScore}-${facts.awayScore}`;
            }
            continue;
          }
          const changed = await gradeSelection(selection, day, todayIndex, dayCache);
          if (changed.changed) updated += 1;
        }
        evaluateCoupon(coupon);
        if (coupon.status === "started" && beforeStatus === "new") {
          pushNotification({
            kind: "started",
            couponId: coupon.id,
            title: `Kupon başladı · ${coupon.periodLabel}`,
            body: coupon.selections.map((selection) => `${selection.home}-${selection.away}`).join(" · "),
          });
        }
        if (coupon.status === "completed" && beforeStatus !== "completed") {
          pushNotification({
            kind: "result",
            couponId: coupon.id,
            title:
              coupon.result === "won"
                ? `Kupon kazandı · ${coupon.periodLabel}`
                : coupon.result === "lost"
                  ? `Kupon kaybetti · ${coupon.periodLabel}`
                  : `Kupon değerlendirilemedi · ${coupon.periodLabel}`,
            body: coupon.reason ?? "",
          });
        }
        if (coupon.status !== beforeStatus || coupon.result !== beforeResult) updated += 1;
      }
    }

    saveStore();
    const finished = Object.values(data.days)
      .flat()
      .filter((coupon) => coupon.status === "completed" && !before.has(coupon.id)).length;

    return { ok: true, at: new Date().toISOString(), created, updated, finished };
  })().finally(() => {
    running = null;
  });
  return running;
}

/* ------------------------------- okuma ----------------------------------- */

export interface CouponBoards {
  fresh: Coupon[];
  started: Coupon[];
  completed: Coupon[];
}

export async function getCouponBoards(): Promise<CouponBoards> {
  await runCouponTick().catch(() => undefined);
  const data = loadStore();
  const all = Object.entries(data.days)
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .flatMap(([, coupons]) => coupons);

  const sorted = [...all].sort((a, b) => {
    if (a.dateKey !== b.dateKey) return a.dateKey < b.dateKey ? 1 : -1;
    return a.periodIndex - b.periodIndex;
  });

  return {
    fresh: sorted.filter((coupon) => coupon.status === "new"),
    started: sorted.filter((coupon) => coupon.status === "started"),
    completed: sorted
      .filter((coupon) => coupon.status === "completed")
      .sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1)),
  };
}

export type StatsRange = "day" | "week" | "month";

export interface CouponStats {
  range: StatsRange;
  label: string;
  total: number;
  won: number;
  lost: number;
  pending: number;
  voided: number;
  rate: number | null;
  perType: { type: SelectionType; label: string; picks: number; hits: number; rate: number | null }[];
}

function dateKeyToUtc(key: string): Date {
  return new Date(`${key.slice(0, 4)}-${key.slice(4, 6)}-${key.slice(6, 8)}T00:00:00+03:00`);
}

export function getCouponStats(range: StatsRange = "day"): CouponStats {
  const data = loadStore();
  const today = istanbulDateKey();
  const todayDate = dateKeyToUtc(today);

  const inRange = (dateKey: string): boolean => {
    if (range === "day") return dateKey === today;
    const date = dateKeyToUtc(dateKey);
    const diffDays = Math.floor((todayDate.getTime() - date.getTime()) / 86_400_000);
    if (range === "week") return diffDays >= 0 && diffDays < 7;
    return diffDays >= 0 && diffDays < 30;
  };

  const coupons = Object.entries(data.days)
    .filter(([dateKey]) => inRange(dateKey))
    .flatMap(([, list]) => list);

  const decided = coupons.filter((coupon) => coupon.result === "won" || coupon.result === "lost");
  const won = coupons.filter((coupon) => coupon.result === "won").length;
  const lost = coupons.filter((coupon) => coupon.result === "lost").length;

  const perType = SELECTION_TYPES.map((type) => {
    let picks = 0;
    let hits = 0;
    for (const coupon of coupons) {
      for (const selection of coupon.selections) {
        if (selection.type !== type) continue;
        if (selection.outcome === "hit") {
          picks += 1;
          hits += 1;
        } else if (selection.outcome === "miss") {
          picks += 1;
        }
      }
    }
    return {
      type,
      label: SELECTION_LABEL[type],
      picks,
      hits,
      rate: picks > 0 ? hits / picks : null,
    };
  });

  return {
    range,
    label: range === "day" ? "Bugün" : range === "week" ? "Son 7 gün" : "Son 30 gün",
    total: coupons.length,
    won,
    lost,
    pending: coupons.filter((coupon) => coupon.result === "pending").length,
    voided: coupons.filter((coupon) => coupon.result === "void").length,
    rate: decided.length > 0 ? won / decided.length : null,
    perType,
  };
}

export async function getNotifications(): Promise<NotificationItem[]> {
  const data = loadStore();
  return [...data.notifications].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, 40);
}

/** Kullanıcı kuponu elle başlatır */
export function startCouponManually(id: string): boolean {
  const data = loadStore();
  for (const coupons of Object.values(data.days)) {
    const coupon = coupons.find((item) => item.id === id);
    if (coupon && coupon.status === "new") {
      coupon.manualStartAt = new Date().toISOString();
      coupon.status = "started";
      coupon.reason = "Kullanıcı kuponu elle başlattı; seçimler devam ediyor.";
      saveStore();
      return true;
    }
  }
  return false;
}
