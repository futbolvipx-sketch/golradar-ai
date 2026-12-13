import { EMPTY_FORM, fetchMatchSummary, type RecentForm } from "./espn";
import { getTodayFeed } from "./feed";
import type { AnalyzedMatch } from "./types";

/* ==========================================================================
   İY 0.5 ÜST GOL — ilk yarıda en az 1 gol
   Olasılık: Poisson(λ_ilk yarı) > 0.5. λ_ilk yarı = maç λ'sı × ilk yarı payı.
   İlk yarı payı sabit varsayılmaz: bugünün BİTMİŞ maçlarının gerçek ESPN
   olay akışından (keyEvents) ölçülür; örnek yetersizse model payı kullanılır.
   ========================================================================== */

const MODEL_SHARE = 0.46;
const CACHE_MS = 30 * 60 * 1000;

export interface FirstHalfCalibration {
  /** İlk yarıda atılan gollerin toplam gollere oranı */
  share: number;
  /** Ölçümde kullanılan bitmiş maç sayısı */
  sampleMatches: number;
  firstHalfGoals: number;
  totalGoals: number;
  source: "sample" | "model";
}

let calibration: { at: number; value: FirstHalfCalibration } | null = null;

function firstHalfGoalCount(
  events: { clock: string; type: string }[],
): number {
  return events.filter((event) => {
    if (!/goal/i.test(event.type)) return false;
    const base = Number.parseInt(event.clock.split("+")[0]?.replace(/[^0-9]/g, "") || "0", 10);
    return Number.isFinite(base) && base > 0 && base <= 45;
  }).length;
}

/**
 * Bugünün bitmiş maçlarından ilk yarı gol payını ölçer.
 * En az 8 gol toplanmazsa model payına (0.46) düşer ve bunu açıkça bildirir.
 */
export async function getFirstHalfCalibration(): Promise<FirstHalfCalibration> {
  if (calibration && Date.now() - calibration.at < CACHE_MS) return calibration.value;

  const feed = await getTodayFeed();
  const finished = feed.matches
    .filter((match) => match.state === "post")
    .slice(0, 10);

  let firstHalfGoals = 0;
  let totalGoals = 0;
  let sampleMatches = 0;

  const summaries = await Promise.all(
    finished.map(async (match) => ({
      match,
      summary: await fetchMatchSummary(match.league.slug, match.id, 86_400),
    })),
  );

  for (const { match, summary } of summaries) {
    if (!summary || summary.events.length === 0) continue;
    const goals = summary.events.filter((event) => /goal/i.test(event.type));
    const sampled = goals.length;
    if (sampled === 0) continue;
    firstHalfGoals += firstHalfGoalCount(summary.events);
    totalGoals += sampled;
    sampleMatches += 1;
  }

  // Küçük örnekte aşırı uçlara savrulmayı önlemek için model payına doğru
  // yumuşatma (prior: 40 gol ≈ 0.46 pay) uygulanır.
  const PRIOR_GOALS = 40;
  const smoothed =
    (firstHalfGoals + MODEL_SHARE * PRIOR_GOALS) / (totalGoals + PRIOR_GOALS);

  const value: FirstHalfCalibration =
    totalGoals >= 8 && sampleMatches >= 2
      ? {
          share: Math.min(0.58, Math.max(0.34, smoothed)),
          sampleMatches,
          firstHalfGoals,
          totalGoals,
          source: "sample",
        }
      : {
          share: MODEL_SHARE,
          sampleMatches,
          firstHalfGoals,
          totalGoals,
          source: "model",
        };

  calibration = { at: Date.now(), value };
  return value;
}

export interface FirstHalfRow {
  match: AnalyzedMatch;
  /** İlk yarıda en az 1 gol olasılığı (0-1) */
  probability: number;
  /** İlk yarı gol beklentisi (λ) */
  lambda: number;
  /** Güven (0-100): model güveni + veri kapsamı */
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
  share: number,
  limit = 6,
): FirstHalfRow[] {
  return matches
    .filter((match) => match.state === "pre")
    .map((match) => {
      const lambda = Math.max(0.12, matchLambda(match) * share);
      const probability = Math.min(0.97, Math.max(0.05, 1 - Math.exp(-lambda)));
      const totalXg = match.prediction.xgHome + match.prediction.xgAway;
      const reasons: string[] = [
        `İlk yarı gol beklentisi ${lambda.toFixed(2)} → en az 1 gol olasılığı %${Math.round(
          probability * 100,
        )}. Maç geneli gol beklentisi ${(matchLambda(match)).toFixed(2)}, toplam xG ${totalXg.toFixed(2)}.`,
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
        lambda,
        confidence,
        form: null as { home: RecentForm; away: RecentForm } | null,
        reasons,
      };
    })
    .sort((a, b) => b.probability - a.probability || b.confidence - a.confidence)
    .slice(0, limit);
}

/**
 * İlk 5 maç için son 5 maç formunu (gerçek sonuçlar) ekleyerek gerekçeleri zenginleştirir.
 */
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
