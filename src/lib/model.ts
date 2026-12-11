/**
 * GOL RADAR AI — olasılık motoru
 * Poisson dağılımı + Dixon-Coles düşük skor düzeltmesi + canlı (in-play) güncelleme.
 * Saf fonksiyonlar: ağ/DB/rastgelelik yok → aynı girdi her zaman aynı çıktı.
 */

export const MODEL_VERSION = "poisson-radar-2.0";

const LEAGUE_AVG_GOALS = 2.68;
const HOME_ATTACK_BOOST = 1.13;
const AWAY_ATTACK_DAMPING = 0.93;
const RHO = -0.055;
const MAX_GOALS = 8;

export interface TeamStrength {
  name: string;
  /** Lig ortalamasına göre gol atma katsayısı (1.0 = ortalama) */
  attack: number;
  /** Lig ortalamasına göre gol yeme katsayısı (1.0 = ortalama, düşük = iyi savunma) */
  defense: number;
  winRate?: number;
  rank?: number;
  played?: number;
  goalsFor?: number;
  goalsAgainst?: number;
  /** W/D/L dizisi → G/B/M (ESPN'den gerçek form) */
  form?: string;
}

export interface Scoreline {
  home: number;
  away: number;
  probability: number;
}

export interface RadarAxis {
  key: string;
  label: string;
  value: number;
}

export interface Prediction {
  modelVersion: string;
  xgHome: number;
  xgAway: number;
  homeWin: number;
  draw: number;
  awayWin: number;
  over15: number;
  over25: number;
  over35: number;
  btts: number;
  topScoreline: Scoreline;
  topScorelines: Scoreline[];
  grid: number[][];
  confidence: number;
  verdict: "MS 1" | "MS X" | "MS 2";
  insight: string;
}

export interface LiveState {
  minute: number;
  homeScore: number;
  awayScore: number;
}

export interface LiveAdjustment {
  minute: number;
  remainingMinutes: number;
  homeWin: number;
  draw: number;
  awayWin: number;
  /** Kalan dakikalarda beklenen toplam gol */
  remainingXg: number;
  /** Mevcut skora göre canlı üst hatları */
  lines: { line: number; probability: number }[];
  nextGoal: number;
  totalSoFar: number;
  tempo: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export function poisson(k: number, lambda: number): number {
  let factorial = 1;
  for (let i = 2; i <= k; i += 1) factorial *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial;
}

function tau(hg: number, ag: number, lambda: number, mu: number): number {
  if (hg === 0 && ag === 0) return 1 - lambda * mu * RHO;
  if (hg === 0 && ag === 1) return 1 + lambda * RHO;
  if (hg === 1 && ag === 0) return 1 + mu * RHO;
  if (hg === 1 && ag === 1) return 1 - RHO;
  return 1;
}

export function expectedGoals(
  home: TeamStrength,
  away: TeamStrength,
): { home: number; away: number } {
  const base = LEAGUE_AVG_GOALS / 2;
  return {
    home: clamp(base * home.attack * away.defense * HOME_ATTACK_BOOST, 0.15, 5.5),
    away: clamp(base * away.attack * home.defense * AWAY_ATTACK_DAMPING, 0.15, 5.5),
  };
}

export function predictMatch(home: TeamStrength, away: TeamStrength): Prediction {
  const xg = expectedGoals(home, away);
  const grid: number[][] = [];
  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let over15 = 0;
  let over25 = 0;
  let over35 = 0;
  let btts = 0;
  const cells: Scoreline[] = [];

  for (let hg = 0; hg <= MAX_GOALS; hg += 1) {
    const row: number[] = [];
    for (let ag = 0; ag <= MAX_GOALS; ag += 1) {
      const raw = poisson(hg, xg.home) * poisson(ag, xg.away) * tau(hg, ag, xg.home, xg.away);
      const p = Math.max(raw, 0);
      row.push(p);

      if (hg > ag) homeWin += p;
      else if (hg === ag) draw += p;
      else awayWin += p;

      const total = hg + ag;
      if (total > 1) over15 += p;
      if (total > 2) over25 += p;
      if (total > 3) over35 += p;
      if (hg > 0 && ag > 0) btts += p;
      cells.push({ home: hg, away: ag, probability: p });
    }
    grid.push(row);
  }

  const total = homeWin + draw + awayWin;
  homeWin /= total;
  draw /= total;
  awayWin /= total;

  const sorted = [...cells].sort((a, b) => b.probability - a.probability);
  const top = sorted[0] ?? { home: 1, away: 1, probability: 0 };

  const maxProb = Math.max(homeWin, draw, awayWin);
  const rivals = [homeWin, draw, awayWin].filter((p) => p !== maxProb);
  const secondBest = rivals.length > 0 ? Math.max(...rivals) : 0;
  const separation = Math.max(maxProb - secondBest, 0);
  const confidence = Math.round(clamp(30 + separation * 98 + top.probability * 72, 25, 94));

  const verdict: Prediction["verdict"] =
    maxProb === homeWin ? "MS 1" : maxProb === draw ? "MS X" : "MS 2";

  return {
    modelVersion: MODEL_VERSION,
    xgHome: round2(xg.home),
    xgAway: round2(xg.away),
    homeWin: round4(homeWin),
    draw: round4(draw),
    awayWin: round4(awayWin),
    over15: round4(over15 / total),
    over25: round4(over25 / total),
    over35: round4(over35 / total),
    btts: round4(btts / total),
    topScoreline: { ...top, probability: round4(top.probability) },
    topScorelines: sorted.slice(0, 6).map((cell) => ({ ...cell, probability: round4(cell.probability) })),
    grid: grid.map((row) => row.map((p) => round4(p))),
    confidence,
    verdict,
    insight: buildInsight(home, away, xg, over25, btts, top, verdict, confidence),
  };
}

function buildInsight(
  home: TeamStrength,
  away: TeamStrength,
  xg: { home: number; away: number },
  over25: number,
  btts: number,
  top: Scoreline,
  verdict: Prediction["verdict"],
  confidence: number,
): string {
  const parts: string[] = [];
  const diff = xg.home - xg.away;

  parts.push(
    `Model ${home.name} için ${round2(xg.home)}, ${away.name} için ${round2(xg.away)} beklenen gol hesapladı; en olası skor ${top.home}-${top.away}.`,
  );

  if (Math.abs(diff) >= 0.5) {
    const favored = diff > 0 ? home.name : away.name;
    parts.push(`${favored} lehine ${round2(Math.abs(diff))} gollük xG farkı var, bu yüzden öneri ${verdict}.`);
  } else {
    parts.push("xG farkı dar; beraberlik olasılığı göz ardı edilmemeli.");
  }

  if (over25 >= 0.58) parts.push(`Gol beklentisi yüksek (2.5 üst %${Math.round(over25 * 100)}).`);
  else if (over25 <= 0.42) parts.push(`Düşük skor profili öne çıkıyor (2.5 üst %${Math.round(over25 * 100)}).`);

  parts.push(
    btts >= 0.55
      ? `İki takım da gol bulabilir (KG %${Math.round(btts * 100)}).`
      : `Karşılıklı gol olasılığı sınırlı (KG %${Math.round(btts * 100)}).`,
  );

  parts.push(`Güven ${confidence}/100.`);
  return parts.join(" ");
}

/** Canlı maç: kalan dakikaya göre Poisson'u yeniden çalıştırır */
export function adjustForLive(prediction: Prediction, state: LiveState): LiveAdjustment {
  const minute = clamp(state.minute, 0, 95);
  const remainingMinutes = Math.max(1, 90 - minute);
  const share = remainingMinutes / 90;

  const lambdaHome = prediction.xgHome * share;
  const lambdaAway = prediction.xgAway * share;

  const currentDiff = state.homeScore - state.awayScore;
  const totalSoFar = state.homeScore + state.awayScore;

  let homeWin = 0;
  let draw = 0;
  let awayWin = 0;
  let nextGoal = 0;
  const finalTotals = new Map<number, number>();

  for (let hAdd = 0; hAdd <= 6; hAdd += 1) {
    for (let aAdd = 0; aAdd <= 6; aAdd += 1) {
      const p = poisson(hAdd, lambdaHome) * poisson(aAdd, lambdaAway);
      const diff = currentDiff + hAdd - aAdd;
      if (diff > 0) homeWin += p;
      else if (diff === 0) draw += p;
      else awayWin += p;

      if (hAdd + aAdd > 0) nextGoal += p;
      const total = totalSoFar + hAdd + aAdd;
      finalTotals.set(total, (finalTotals.get(total) ?? 0) + p);
    }
  }

  const norm = homeWin + draw + awayWin || 1;
  const lineValues = [0.5, 1.5, 2.5, 3.5].map((line) => {
    let over = 0;
    for (const [total, p] of finalTotals) if (total > line) over += p;
    return { line, probability: round4(over / norm) };
  });

  return {
    minute,
    remainingMinutes,
    homeWin: round4(homeWin / norm),
    draw: round4(draw / norm),
    awayWin: round4(awayWin / norm),
    remainingXg: round2(lambdaHome + lambdaAway),
    lines: lineValues,
    nextGoal: round4(nextGoal / norm),
    totalSoFar,
    tempo: Math.round(clamp((lambdaHome + lambdaAway) * 34 + 30, 20, 96)),
  };
}

const clampAxis = (value: number): number => Math.round(clamp(value, 8, 96));

/** Gerçek sezon verisinden 6 eksenli radar */
export function teamRadar(team: TeamStrength): RadarAxis[] {
  const played = team.played ?? 0;
  const goalsFor = team.goalsFor ?? 0;
  const goalsAgainst = team.goalsAgainst ?? 0;
  const winRate = team.winRate ?? 0;
  const rank = team.rank ?? 10;

  return [
    { key: "attack", label: "Hücum", value: clampAxis((team.attack / 2) * 100) },
    { key: "defense", label: "Savunma", value: clampAxis(((1.6 - team.defense) / 1.1) * 100) },
    { key: "form", label: "Form", value: clampAxis(winRate * 118) },
    {
      key: "goals",
      label: "Gol Ort.",
      value: clampAxis(played > 0 ? ((goalsFor / played) / 3) * 100 : 45),
    },
    {
      key: "solidity",
      label: "Sağlamlık",
      value: clampAxis(played > 0 ? 100 - ((goalsAgainst / played) / 3) * 100 : 45),
    },
    { key: "rank", label: "Sıra", value: clampAxis(100 - (rank - 1) * 5) },
  ];
}

export function formToTurkish(form: string): string {
  return form
    .toUpperCase()
    .split("")
    .map((c) => (c === "W" ? "G" : c === "D" ? "B" : c === "L" ? "M" : ""))
    .join("");
}

export function formSequence(form: string): ("G" | "B" | "M")[] {
  return formToTurkish(form)
    .split("")
    .filter((c): c is "G" | "B" | "M" => c === "G" || c === "B" || c === "M");
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;
