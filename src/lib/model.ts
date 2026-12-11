/**
 * GOL RADAR AI — tahmin motoru
 * Poisson dağılımı + Dixon-Coles düşük skor düzeltmesi.
 * Saf fonksiyonlar: DB, ağ veya rastgelelik yok → aynı girdi her zaman aynı çıktı.
 */

export const MODEL_VERSION = "poisson-radar-1.2" as const;

/** Lig başına maç ortalaması toplam gol (Süper Lig ~2.7) */
const LEAGUE_AVG_GOALS = 2.68;
/** Ev sahibi avantajı çarpanları */
const HOME_ATTACK_BOOST = 1.13;
const AWAY_ATTACK_DAMPING = 0.93;
/** Dixon-Coles düşük skor bağımlılık parametresi */
const RHO = -0.055;
const MAX_GOALS = 8;

export interface TeamStrength {
  name: string;
  attack: number;
  defense: number;
  form: string;
  tempo: number;
  setPiece: number;
  discipline: number;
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
  tempoIndex: number;
}

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/** Poisson olasılık kütle fonksiyonu */
export function poisson(k: number, lambda: number): number {
  let factorial = 1;
  for (let i = 2; i <= k; i += 1) factorial *= i;
  return (Math.exp(-lambda) * Math.pow(lambda, k)) / factorial;
}

/** Dixon-Coles düşük skor düzeltmesi (0-0, 0-1, 1-0, 1-1 hücreleri) */
function tau(hg: number, ag: number, lambda: number, mu: number): number {
  if (hg === 0 && ag === 0) return 1 - lambda * mu * RHO;
  if (hg === 0 && ag === 1) return 1 + lambda * RHO;
  if (hg === 1 && ag === 0) return 1 + mu * RHO;
  if (hg === 1 && ag === 1) return 1 - RHO;
  return 1;
}

/** Beklenen goller: lig ortalaması × hücum gücü × rakibin savunma katsayısı */
export function expectedGoals(home: TeamStrength, away: TeamStrength): {
  home: number;
  away: number;
} {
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
      const raw =
        poisson(hg, xg.home) * poisson(ag, xg.away) * tau(hg, ag, xg.home, xg.away);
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
  const confidence = Math.round(
    clamp(30 + separation * 210 + top.probability * 105, 25, 97),
  );

  const verdict: Prediction["verdict"] =
    maxProb === homeWin ? "MS 1" : maxProb === draw ? "MS X" : "MS 2";

  const tempoIndex = Math.round((home.tempo + away.tempo) / 2);

  const insight = buildInsight({
    home,
    away,
    xg,
    over25,
    btts,
    top,
    verdict,
    confidence,
  });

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
    topScorelines: sorted.slice(0, 5).map((c) => ({ ...c, probability: round4(c.probability) })),
    grid: grid.map((row) => row.map((p) => round4(p))),
    confidence,
    verdict,
    insight,
    tempoIndex,
  };
}

function buildInsight(input: {
  home: TeamStrength;
  away: TeamStrength;
  xg: { home: number; away: number };
  over25: number;
  btts: number;
  top: Scoreline;
  verdict: Prediction["verdict"];
  confidence: number;
}): string {
  const { home, away, xg, over25, btts, top, verdict, confidence } = input;
  const diff = xg.home - xg.away;
  const parts: string[] = [];

  parts.push(
    `Motor ${home.name} için ${round2(xg.home)}, ${away.name} için ${round2(xg.away)} beklenen gol hesapladı; radardaki en olası skor ${top.home}-${top.away}.`,
  );

  if (Math.abs(diff) >= 0.55) {
    const favored = diff > 0 ? home.name : away.name;
    parts.push(`${favored} lehine anlamlı bir xG farkı var (${round2(Math.abs(diff))}), bu yüzden model ${verdict} tarafında.`);
  } else {
    parts.push("xG farkı dar olduğu için beraberlik olasılığı göz ardı edilmemeli.");
  }

  if (over25 >= 0.58) {
    parts.push(`Toplam gol beklentisi yüksek (2.5 üst %${Math.round(over25 * 100)}).`);
  } else if (over25 <= 0.42) {
    parts.push(`Düşük skorlu bir maç profili öne çıkıyor (2.5 üst %${Math.round(over25 * 100)}).`);
  }

  if (btts >= 0.55) {
    parts.push(`İki takım da gol bulabilir (KG %${Math.round(btts * 100)}).`);
  } else {
    parts.push(`Karşılıklı gol olasılığı sınırlı (KG %${Math.round(btts * 100)}).`);
  }

  parts.push(`Güven skoru ${confidence}/100 — form, tempo ve duran top katsayıları dahil edildi.`);

  return parts.join(" ");
}

/** Takım katsayılarından 6 eksenli radar verisi */
export function teamRadar(team: TeamStrength): RadarAxis[] {
  const formScore = formPoints(team.form);
  // Katsayılar 0-100 radar ölçeğine yayılır; uçlarda kırpma (doyum) olmaması için
  // lig gerçekliğindeki aralıklar (hücum 0.9-2.1, savunma 0.6-1.4) baz alınır.
  return [
    { key: "attack", label: "Hücum", value: clamp(Math.round((team.attack / 2.1) * 100), 8, 96) },
    { key: "defense", label: "Savunma", value: clamp(Math.round(((1.45 - team.defense) / 0.9) * 100), 8, 96) },
    { key: "form", label: "Form", value: clamp(Math.round(formScore), 8, 96) },
    { key: "tempo", label: "Tempo", value: clamp(Math.round(team.tempo), 8, 96) },
    { key: "setPiece", label: "Duran Top", value: clamp(Math.round(team.setPiece), 8, 96) },
    { key: "discipline", label: "Disiplin", value: clamp(Math.round(team.discipline), 8, 96) },
  ];
}

/** Formu puan/100'e çevir: G=95, B=62, M=28 ortalaması */
export function formPoints(form: string): number {
  const map: Record<string, number> = { G: 92, B: 58, M: 22 };
  const chars = form.toUpperCase().split("").filter((c) => c in map);
  if (chars.length === 0) return 50;
  const sum = chars.reduce((acc, c) => acc + (map[c] ?? 50), 0);
  return sum / chars.length;
}

export function formSequence(form: string): ("G" | "B" | "M")[] {
  return form
    .toUpperCase()
    .split("")
    .filter((c): c is "G" | "B" | "M" => c === "G" || c === "B" || c === "M");
}

const round2 = (n: number): number => Math.round(n * 100) / 100;
const round4 = (n: number): number => Math.round(n * 10000) / 10000;
