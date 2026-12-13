import { EMPTY_FORM, fetchAllEvents, fetchMatchSummary, istanbulDateKey, type RecentForm } from "./espn";
import { getTodayFeed } from "./feed";
import type { AnalyzedMatch } from "./types";

/* ==========================================================================
   İY 0.5 ÜST GOL — ilk yarıda en az 1 gol
   Olasılık = Poisson modeli (λ_ilk yarı) ile GERÇEK ölçümün karışımı.
   Ölçüm: son 3 günün bitmiş maçlarında (i) gollerin kaçta kaçı ilk yarıda atıldı,
   (ii) kaç maçta ilk yarıda en az 1 gol oldu. Hepsi ESPN keyEvents'ten sayılır;
   ölçüm yoksa model payına düşülür ve bu ekranda açıkça yazılır.
   ========================================================================== */

const MODEL_SHARE = 0.46;
const CACHE_MS = 30 * 60 * 1000;
/** Ölçüm için taranacak en fazla maç ve gün sayısı */
const MAX_MATCHES = 30;
const DAYS_BACK = 2;

export interface FirstHalfCalibration {
  /** İlk yarıda atılan gollerin toplam gollere oranı (ölçüm + yumuşatma) */
  share: number;
  /** Ölçüme giren bitmiş maç sayısı */
  sampleMatches: number;
  /** Bu maçlarda ilk yarıda en az 1 gol olan maç sayısı */
  withFirstHalfGoal: number;
  /** Gerçekleşen İY 0.5 üst oranı (maç bazında) */
  empiricalRate: number | null;
  firstHalfGoals: number;
  totalGoals: number;
  /** Olasılık karışımında ölçümün ağırlığı (0-1) */
  blend: number;
  source: "sample" | "model";
}

let calibration: { at: number; value: FirstHalfCalibration } | null = null;

function firstHalfGoalsIn(events: { clock: string; type: string }[]): number {
  return events.filter((event) => {
    if (!/goal/i.test(event.type)) return false;
    const base = Number.parseInt(event.clock.split("+")[0]?.replace(/[^0-9]/g, "") || "0", 10);
    return Number.isFinite(base) && base > 0 && base <= 45;
  }).length;
}

async function sampleMatches(): Promise<{ id: string; slug: string }[]> {
  const feed = await getTodayFeed();
  const picks: { id: string; slug: string }[] = feed.matches
    .filter((match) => match.state === "post")
    .map((match) => ({ id: match.id, slug: match.league.slug }));

  for (let back = 1; back <= DAYS_BACK && picks.length < MAX_MATCHES; back += 1) {
    const key = istanbulDateKey(new Date(Date.now() - back * 86_400_000));
    const events = await fetchAllEvents(key).catch(() => []);
    for (const event of events) {
      if (event.state !== "post") continue;
      picks.push({ id: event.id, slug: event.league.slug });
      if (picks.length >= MAX_MATCHES) break;
    }
  }

  const seen = new Set<string>();
  return picks.filter((pick) => (seen.has(pick.id) ? false : seen.add(pick.id))).slice(0, MAX_MATCHES);
}

/**
 * Son 3 günün bitmiş maçlarından ilk yarı istatistiklerini ölçer.
 * Yeterli veri yoksa model payına (0.46) düşer ve bunu bildirir.
 */
export async function getFirstHalfCalibration(): Promise<FirstHalfCalibration> {
  if (calibration && DATE_NOW() - calibration.at < CACHE_MS) return calibration.value;

  const picks = await sampleMatches();
  let firstHalfGoals = 0;
  let totalGoals = 0;
  let sampleMatchesCount = 0;
  let withFirstHalfGoal = 0;

  for (let i = 0; i < picks.length; i += 6) {
    const chunk = picks.slice(i, i + 6);
    const summaries = await Promise.all(
      chunk.map((pick) => fetchMatchSummary(pick.slug, pick.id, 86_400)),
    );
    for (const summary of summaries) {
      // Olay akışı hiç yoksa veri sayılmaz; 0-0 biten maçlar da örnekleme DAHİLDİR
      // (ilk yarıda gol olmadığı için "tutmamış" sayılır).
      if (!summary || summary.events.length === 0) continue;
      const goals = summary.events.filter((event) => /goal/i.test(event.type));
      const firstHalf = firstHalfGoalsIn(summary.events);
      firstHalfGoals += firstHalf;
      totalGoals += goals.length;
      withFirstHalfGoal += firstHalf > 0 ? 1 : 0;
      sampleMatchesCount += 1;
    }
  }

  // Küçük örnekte aşırı uçlara savrulmayı önlemek için model payına yumuşatma (prior 40 gol).
  const PRIOR_GOALS = 40;
  const smoothedShare = (firstHalfGoals + MODEL_SHARE * PRIOR_GOALS) / (totalGoals + PRIOR_GOALS);
  const enough = sampleMatchesCount >= 6;
  const empiricalRate = sampleMatchesCount > 0 ? withFirstHalfGoal / sampleMatchesCount : null;

  const value: FirstHalfCalibration = {
    share: enough ? Math.min(0.58, Math.max(0.34, smoothedShare)) : MODEL_SHARE,
    sampleMatches: sampleMatchesCount,
    withFirstHalfGoal,
    empiricalRate: enough ? empiricalRate : null,
    firstHalfGoals,
    totalGoals,
    // Ölçüm büyüdükçe ağırlığı artar (en fazla %35).
    blend: enough ? Math.min(0.35, Math.max(0.15, sampleMatchesCount / 120)) : 0,
    source: enough ? "sample" : "model",
  };

  calibration = { at: DATE_NOW(), value };
  return value;
}

/** Test edilebilirlik için saat kaynağı tek noktada */
function DATE_NOW(): number {
  return Date.now();
}

export interface FirstHalfRow {
  match: AnalyzedMatch;
  /** İlk yarıda en az 1 gol olasılığı (0-1) */
  probability: number;
  /** Yalnız Poisson modelinin olasılığı */
  modelProbability: number;
  /** İlk yarı gol beklentisi (λ) */
  lambda: number;
  /** Güven (0-100) */
  confidence: number;
  form: { home: RecentForm; away: RecentForm } | null;
  reasons: string[];
}

/** Maç λ'sı: modelin ilk yarı λ'sından geri hesaplanır (λ_iy = λ_maç × pay). */
function matchLambda(match: AnalyzedMatch): number {
  const l1y = match.firstHalf.lambda;
  if (!Number.isFinite(l1y) || l1y <= 0) return 2.6;
  return l1y / MODEL_SHARE;
}

export function firstHalfBoard(
  matches: AnalyzedMatch[],
  calibration: FirstHalfCalibration,
  limit = 6,
): FirstHalfRow[] {
  return matches
    .filter((match) => match.state === "pre")
    .map((match) => {
      const lambda = Math.max(0.12, matchLambda(match) * calibration.share);
      const modelProbability = Math.min(0.97, Math.max(0.05, 1 - Math.exp(-lambda)));
      const probability =
        calibration.empiricalRate === null
          ? modelProbability
          : modelProbability * (1 - calibration.blend) + calibration.empiricalRate * calibration.blend;

      const totalXg = match.prediction.xgHome + match.prediction.xgAway;
      const reasons: string[] = [
        `İlk yarı gol beklentisi ${lambda.toFixed(2)} → Poisson modeli %${Math.round(
          modelProbability * 100,
        )}${
          calibration.empiricalRate === null
            ? "."
            : `; son ${calibration.sampleMatches} bitmiş maçın ${calibration.withFirstHalfGoal} tanesinde ilk yarıda gol vardı (%${Math.round(
                calibration.empiricalRate * 100,
              )}) → birleşik %${Math.round(probability * 100)}.`
        }`,
        `Maç geneli gol beklentisi ${matchLambda(match).toFixed(2)}, toplam xG ${totalXg.toFixed(2)}.`,
      ];

      if (match.odds) {
        reasons.push(
          `${match.odds.provider} piyasası toplam ${match.odds.totalLine} çizgisinde üstü %${Math.round(
            match.odds.over * 100,
          )} görüyor — yüksek gol beklentisi ilk yarıya da yansıyor.`,
        );
      }

      if (match.teamStats?.home && match.teamStats?.away) {
        const homeShots = match.teamStats.home.shots / Math.max(1, match.teamStats.home.played);
        const awayShots = match.teamStats.away.shots / Math.max(1, match.teamStats.away.played);
        reasons.push(
          `Sezon şut ortalaması: ${match.home.shortName} ${homeShots.toFixed(
            1,
          )} · ${match.away.shortName} ${awayShots.toFixed(1)} — şut hacmi erken golleri destekliyor.`,
        );
      }

      const confidence = Math.round(
        Math.min(96, probability * 100 * 0.72 + match.prediction.confidence * 0.28),
      );

      return {
        match,
        probability,
        modelProbability,
        lambda,
        confidence,
        form: null as { home: RecentForm; away: RecentForm } | null,
        reasons,
      };
    })
    .sort((a, b) => b.probability - a.probability || b.confidence - a.confidence)
    .slice(0, limit);
}

/** İlk 5 maç için son 5 maç formunu (gerçek sonuçlar) ekleyerek gerekçeleri zenginleştirir. */
export async function enrichFirstHalfRows(rows: FirstHalfRow[]): Promise<FirstHalfRow[]> {
  const enriched = await Promise.all(
    rows.map(async (row) => {
      const summary = await fetchMatchSummary(row.match.league.slug, row.match.id, 21_600);
      const home = summary?.lastFive.home ?? EMPTY_FORM;
      const away = summary?.lastFive.away ?? EMPTY_FORM;
      if (home.played === 0 && away.played === 0) return row;

      const totals = [home, away].filter((form) => form.played > 0);
      const avgGoals =
        totals.reduce((sum, form) => sum + (form.goalsFor + form.goalsAgainst) / form.played, 0) /
        totals.length;
      const reasons = [
        ...row.reasons,
        `Son 5 maçta maç başına ${avgGoals.toFixed(
          1,
        )} gol: ${row.match.home.shortName} ${home.scores.slice(0, 5).join(", ") || "—"} · ${
          row.match.away.shortName
        } ${away.scores.slice(0, 5).join(", ") || "—"}.`,
      ];
      return { ...row, form: { home, away }, reasons };
    }),
  );
  return enriched.sort((a, b) => b.probability - a.probability);
}
