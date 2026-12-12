import type { EspnEvent, EspnOdds, LeagueTable, MatchSummary, TeamSeasonStats } from "./espn";
import {
  adjustForLive,
  formToTurkish,
  predictMatch,
  teamRadar,
  type Prediction,
  type TeamStrength,
} from "./model";
import type { AnalyzedMatch, CornerLine, GoalSignal, Pick, Signal, TeamView } from "./types";

type MatchBase = Omit<
  AnalyzedMatch,
  | "signal"
  | "pick"
  | "cornerEstimate"
  | "corners"
  | "markets"
  | "cornerPick"
  | "cornerLines"
  | "goalSignal"
  | "goalRec"
  | "goalProb"
  | "firstHalf"
  | "odds"
  | "teamStats"
  | "reliability"
  | "goalScore"
  | "cornerScore"
  | "marketEdge"
>;

const NEUTRAL = { attack: 1, defense: 1, winRate: 0.33, rank: 10, played: 0, goalsFor: 0, goalsAgainst: 0 };

const clampNum = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

/**
 * Form katsayısı: son maçlardaki galibiyet oranı ligin normalinden (%40) sapıyorsa
 * hücum/hücum savunma katsayıları hafifçe kaydırılır (en fazla ±%12).
 */
function formFactor(form: string): number {
  const rate = winRateFromForm(form);
  if (rate === null) return 0;
  return clampNum((rate - 0.4) * 0.26, -0.12, 0.12);
}

function buildStrength(
  teamId: string,
  name: string,
  form: string,
  table: LeagueTable,
): TeamStrength {
  const row = table.get(teamId);
  const derivedWinRate = winRateFromForm(form);

  if (!row) {
    return {
      name,
      attack: NEUTRAL.attack,
      defense: NEUTRAL.defense,
      winRate: derivedWinRate ?? NEUTRAL.winRate,
      rank: NEUTRAL.rank,
      played: NEUTRAL.played,
      goalsFor: NEUTRAL.goalsFor,
      goalsAgainst: NEUTRAL.goalsAgainst,
      form: formToTurkish(form),
    };
  }

  const ff = formFactor(form);
  return {
    name,
    attack: clampNum(row.attack * (1 + ff), 0.45, 2.2),
    defense: clampNum(row.defense * (1 - ff * 0.85), 0.45, 2.2),
    winRate: row.played > 0 ? row.winRate : (derivedWinRate ?? NEUTRAL.winRate),
    rank: row.rank,
    played: row.played,
    goalsFor: row.goalsFor,
    goalsAgainst: row.goalsAgainst,
    form: formToTurkish(form),
  };
}

function winRateFromForm(form: string): number | null {
  const letters = form.toUpperCase().split("");
  if (letters.length === 0) return null;
  const wins = letters.filter((c) => c === "W").length;
  return wins / letters.length;
}

function toTeamView(
  competitor: EspnEvent["home"],
  table: LeagueTable,
  stats: MatchSummary["homeStats"] | null,
): TeamView {
  const strength = buildStrength(
    competitor.team.id,
    competitor.team.name,
    competitor.form,
    table,
  );
  return {
    id: competitor.team.id,
    name: competitor.team.name,
    shortName: competitor.team.shortName,
    abbreviation: competitor.team.abbreviation,
    logo: competitor.team.logo,
    color: competitor.team.color,
    score: Number.parseInt(competitor.score, 10) || 0,
    form: competitor.form,
    radar: teamRadar(strength),
    strength,
    stats,
  };
}

function minutesFromDetail(detail: string, clock: string): number | null {
  const source = `${detail} ${clock}`;
  const match = source.match(/(\d{1,3})/);
  if (!match) return null;
  const value = Number.parseInt(match[1] ?? "", 10);
  return Number.isFinite(value) ? Math.min(value, 95) : null;
}

interface PickWindow {
  min: number;
  max: number;
  /** Pencere boşsa hedefe en yakın olasılık seçilir */
  target: number;
}

/**
 * Öneri seçimi: en olası AMA bariz olmayan piyasa.
 * "1.5 üst %93" gibi bilgi değeri düşük seçimler pencereden çıkarılır.
 */
function choosePick(options: Pick[], window: PickWindow): Pick {
  const viable = options.filter(
    (option) => Number.isFinite(option.probability) && option.probability > 0,
  );
  if (viable.length === 0) {
    return { market: "MS", label: "MS 1", probability: 0.33, confidence: 40 };
  }

  const inWindow = viable.filter(
    (option) => option.probability >= window.min && option.probability <= window.max,
  );
  // Pencere boşsa "bariz" seçimlere (%95+) kaçmamak için önce üst sınırın altına bakılır
  const underMax = viable.filter((option) => option.probability <= window.max);
  const pool = inWindow.length > 0 ? inWindow : underMax.length > 0 ? underMax : viable;
  const best = [...pool].sort(
    (a, b) =>
      Math.abs(a.probability - window.target) - Math.abs(b.probability - window.target) ||
      b.probability - a.probability,
  )[0] as Pick;
  // Gösterimde %97 üzeri yüzde kullanılmaz (bilgi değeri yok)
  return { ...best, probability: Math.min(best.probability, 0.97) };
}

/** Gol sinyali eşiği — bu yüzdenin altındaki gol sinyalleri gösterilmez */
export const GOAL_SIGNAL_THRESHOLD = 0.75;

/** Poisson: P(X > line) — line 8.5 ise P(X >= 9) */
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

const CORNER_LINES = [7.5, 8.5, 9.5, 10.5, 11.5];
const GOAL_LINES = [1.5, 2.5, 3.5];
/** Öneri olarak sunulan gol hatları — sadece 1.5 ve 2.5 üst */
const GOAL_REC_LINES = [1.5, 2.5];

function buildCornerLines(expected: number): CornerLine[] {
  return CORNER_LINES.map((line) => ({
    line,
    probability: Math.round(poissonOver(expected, line) * 1000) / 1000,
    label: `${line} Üst korner`,
  }));
}

/** En güvenilir korner üst hattı: ~%78 civarına en yakın hat */
function pickCorner(lines: CornerLine[]): CornerLine | null {
  if (lines.length === 0) return null;
  const window = lines.filter((l) => l.probability >= 0.58 && l.probability <= 0.92);
  const pool = window.length > 0 ? window : lines;
  return [...pool].sort((a, b) => Math.abs(a.probability - 0.8) - Math.abs(b.probability - 0.8))[0] ?? null;
}

/**
 * Gol sinyali: 1.5 / 2.5 / 3.5 üst hatlarından en güveniliri (%95 üstü bariz sayılır),
 * %75 eşiğinin altındaysa sinyal yok.
 */
function bestGoalLine(probabilities: Record<number, number>): GoalSignal | null {
  const candidates = GOAL_REC_LINES.map((line) => ({
    line,
    probability: probabilities[line] ?? 0,
    label: `${line} Üst`,
  })).filter((c) => c.probability > 0 && c.probability <= 0.95);

  const best = [...candidates].sort((a, b) => b.probability - a.probability)[0];
  if (!best) return null;
  return { line: best.line, probability: Math.round(best.probability * 1000) / 1000, label: best.label };
}

/** Bir üst hattın olasılığından toplam gol beklentisini (lambda) geri çıkarır */
function lambdaFromOver(overProbability: number, line: number): number {
  if (overProbability <= 0.02) return 0.6;
  if (overProbability >= 0.985) return 5.6;
  let low = 0.2;
  let high = 7.5;
  for (let i = 0; i < 26; i += 1) {
    const mid = (low + high) / 2;
    if (poissonOver(mid, line) < overProbability) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/**
 * Model gol beklentisini piyasa (DraftKings) beklentisiyle harmanlar.
 * Model tek başına kalibre değildir; piyasa varsa %68 model + %32 piyasa kullanılır
 * ve 1.5 / 2.5 / 3.5 üst olasılıkları harmanlanmış lambda'dan yeniden üretilir.
 */
function calibrateGoals(
  prediction: Prediction,
  odds: EspnOdds | null,
): { over15: number; over25: number; over35: number; marketWeight: number; lambda: number } {
  const modelLambda = lambdaFromOver(prediction.over25, 2.5);
  if (!odds || !Number.isFinite(odds.over) || odds.over <= 0.02 || odds.over >= 0.98) {
    return {
      over15: prediction.over15,
      over25: prediction.over25,
      over35: prediction.over35,
      marketWeight: 0,
      lambda: modelLambda,
    };
  }
  const marketLam = marketLambda(odds.totalLine, odds.over);
  const lambda = clampNum(modelLambda * 0.68 + marketLam * 0.32, 0.6, 6.2);
  return {
    over15: poissonOver(lambda, 1.5),
    over25: poissonOver(lambda, 2.5),
    over35: poissonOver(lambda, 3.5),
    marketWeight: 0.32,
    lambda,
  };
}

/**
 * İlk yarı gol beklentisi: gollerin yaklaşık %46'sı ilk yarıda atılır.
 * `P(ilk yarıda en az 1 gol) = 1 - e^(-lambda_1y)`.
 */
const FIRST_HALF_SHARE = 0.46;

function firstHalfGoal(matchLambda: number): { probability: number; lambda: number } {
  const halfLambda = Math.max(0.15, matchLambda * FIRST_HALF_SHARE);
  return {
    probability: Math.min(0.97, Math.max(0.12, 1 - Math.exp(-halfLambda))),
    lambda: Math.round(halfLambda * 100) / 100,
  };
}

function preMatchPick(prediction: Prediction, event: EspnEvent): Pick {
  const confidence = prediction.confidence;
  const options: Pick[] = [
    { market: "1X2", label: `MS 1 · ${event.home.team.shortName}`, probability: prediction.homeWin, confidence },
    { market: "1X2", label: "MS X", probability: prediction.draw, confidence },
    { market: "1X2", label: `MS 2 · ${event.away.team.shortName}`, probability: prediction.awayWin, confidence },
    { market: "Gol", label: "1.5 Üst", probability: prediction.over15, confidence },
    { market: "Gol", label: "2.5 Üst", probability: prediction.over25, confidence },
    { market: "Gol", label: "3.5 Üst", probability: prediction.over35, confidence },
    { market: "Gol", label: "2.5 Alt", probability: 1 - prediction.over25, confidence },
    { market: "KG", label: "Karşılıklı gol var", probability: prediction.btts, confidence },
    { market: "KG", label: "KG yok", probability: 1 - prediction.btts, confidence },
  ];
  // Yüzdeler yüksek kalsın: pencere %62–90, hedef ~%78
  return choosePick(options, { min: 0.62, max: 0.9, target: 0.78 });
}

function liveSignal(
  match: MatchBase,
  summary: MatchSummary | null,
): { signal: Signal; pick: Pick } {
  const live = match.live;
  const minute = match.minute ?? 0;
  const homeShots = summary?.homeStats.shots ?? null;
  const awayShots = summary?.awayStats.shots ?? null;
  const homeSot = summary?.homeStats.shotsOnTarget ?? null;
  const awaySot = summary?.awayStats.shotsOnTarget ?? null;
  const homeCorners = summary?.homeStats.corners ?? null;
  const awayCorners = summary?.awayStats.corners ?? null;

  const totalShots = (homeShots ?? 0) + (awayShots ?? 0);
  const totalSot = (homeSot ?? 0) + (awaySot ?? 0);
  const totalCorners = (homeCorners ?? 0) + (awayCorners ?? 0);
  const goals = match.home.score + match.away.score;

  const intensity = clampScore(
    34 + totalSot * 6 + totalShots * 1.6 + totalCorners * 1.1 + goals * 7 + Math.max(0, 60 - Math.abs(45 - minute)) * 0.2,
    28,
    97,
  );
  const score = Math.round(intensity * 0.62 + (live ? Math.max(live.homeWin, live.draw, live.awayWin) * 100 : 40) * 0.38);

  const leader =
    !live ? null : live.homeWin >= live.draw && live.homeWin >= live.awayWin
      ? { label: `MS 1 · ${match.home.shortName}`, prob: live.homeWin }
      : live.awayWin >= live.draw
        ? { label: `MS 2 · ${match.away.shortName}`, prob: live.awayWin }
        : { label: "MS X", prob: live.draw };

  const over25 = live?.lines.find((line) => line.line === 2.5)?.probability ?? 0.5;
  const over35 = live?.lines.find((line) => line.line === 3.5)?.probability ?? 0.4;

  const pickOptions: Pick[] = [];
  if (leader) pickOptions.push({ market: "1X2", label: leader.label, probability: leader.prob, confidence: score });
  pickOptions.push({ market: "Gol", label: "2.5 Üst", probability: over25, confidence: score });
  pickOptions.push({ market: "Gol", label: "3.5 Üst", probability: over35, confidence: score });

  const pick = choosePick(pickOptions, { min: 0.55, max: 0.92, target: 0.78 });

  const detailParts: string[] = [`${minute}'`];
  if (totalShots > 0) detailParts.push(`${totalShots} şut (${totalSot} isabet)`);
  if (totalCorners > 0) detailParts.push(`${totalCorners} korner`);
  if (totalShots === 0 && live) detailParts.push(`${Math.round(over25 * 100)}% 2.5 üst`);

  const title =
    totalSot >= 5
      ? "Yoğun baskı, isabetli şutlar"
      : goals >= 2
        ? "Gol düğümü çözüldü"
        : totalCorners >= 6
          ? "Korner baskısı sürüyor"
          : leader
            ? `${leader.label} öne çıkıyor`
            : "Canlı tempo";

  return {
    signal: {
      score: clampScore(score, 20, 97),
      title,
      detail: detailParts.join(" · "),
      tone: score >= 72 ? "hot" : score >= 55 ? "warm" : "calm",
    },
    pick,
  };
}

function preMatchSignal(
  match: MatchBase,
  pick: Pick,
): Signal {
  return {
    score: match.prediction.confidence,
    title: pick.label,
    detail: `xG ${match.prediction.xgHome.toFixed(2)} – ${match.prediction.xgAway.toFixed(2)} · 2.5 üst %${Math.round(
      match.prediction.over25 * 100,
    )}`,
    tone: match.prediction.confidence >= 72 ? "hot" : match.prediction.confidence >= 55 ? "warm" : "calm",
  };
}

function cornerEstimate(
  match: MatchBase,
  summary: MatchSummary | null,
  homeStats?: TeamSeasonStats | null,
  awayStats?: TeamSeasonStats | null,
): number {
  const homeCorners = summary?.homeStats.corners ?? 0;
  const awayCorners = summary?.awayStats.corners ?? 0;
  const observed = homeCorners + awayCorners;

  const strengthFactor =
    (match.home.strength.attack + match.away.strength.attack) / 2 +
    (2 - (match.home.strength.defense + match.away.strength.defense) / 2) * 0.15;

  const modelBaseline = 8.6 + (strengthFactor - 1) * 3.4;

  if (match.state === "pre") {
    // Gerçek sezon korner verisi varsa model tahminiyle harmanlanır
    if (homeStats && awayStats && homeStats.played > 0 && awayStats.played > 0) {
      const homeFor = homeStats.cornersWon / homeStats.played;
      const homeAgainst = homeStats.cornersLost / homeStats.played;
      const awayFor = awayStats.cornersWon / awayStats.played;
      const awayAgainst = awayStats.cornersLost / awayStats.played;
      const fromTeams = (homeFor + awayAgainst) / 2 + (awayFor + homeAgainst) / 2;
      // Şut hacmi korner baskısının en iyi göstergesi: maç başına toplam şut
      const combinedPlayed = homeStats.played + awayStats.played;
      const shotsPerMatch =
        combinedPlayed > 0 ? (homeStats.shots + awayStats.shots) / combinedPlayed : 22;
      const shotsFactor = clampNum(1 + (shotsPerMatch - 22) * 0.007, 0.9, 1.14);
      const blended = (fromTeams * 0.72 + modelBaseline * 0.28) * shotsFactor;
      return Math.round(blended * 2) / 2;
    }
    return Math.round(modelBaseline * 2) / 2;
  }

  const baseline = modelBaseline;

  const minute = Math.max(5, match.minute ?? 45);
  const expectedRemaining = (baseline * (90 - minute)) / 90;
  return Math.round((observed + expectedRemaining) * 2) / 2;
}

export function analyzeEvent(
  event: EspnEvent,
  table: LeagueTable,
  summary: MatchSummary | null,
  extras?: { homeStats?: TeamSeasonStats | null; awayStats?: TeamSeasonStats | null },
): AnalyzedMatch {
  const minute =
    event.state === "in" ? minutesFromDetail(event.statusDetail, event.clock) : event.state === "post" ? 90 : null;

  const home = toTeamView(event.home, table, summary?.homeStats ?? null);
  const away = toTeamView(event.away, table, summary?.awayStats ?? null);

  const prediction = predictMatch(home.strength, away.strength);

  const live =
    event.state === "in" && minute !== null
      ? adjustForLive(prediction, { minute, homeScore: home.score, awayScore: away.score })
      : null;

  const cornerExpected = cornerEstimate(
    {
      id: event.id,
      slug: event.id,
      league: event.league,
      kickoff: event.date,
      state: event.state,
      statusDetail: event.statusDetail,
      clock: event.clock,
      minute,
      venue: event.venue,
      broadcast: event.broadcast,
      home,
      away,
      prediction,
      live,
      events: summary?.events ?? [],
    },
    summary,
    extras?.homeStats ?? null,
    extras?.awayStats ?? null,
  );

  const base = {
    id: event.id,
    slug: event.id,
    league: event.league,
    kickoff: event.date,
    state: event.state,
    statusDetail: event.statusDetail,
    clock: event.clock,
    minute,
    venue: event.venue,
    broadcast: event.broadcast,
    home,
    away,
    prediction,
    live,
    events: summary?.events ?? [],
  } satisfies MatchBase;

  const cornerLines = buildCornerLines(cornerExpected);
  const cornerPick = pickCorner(cornerLines);

  if (event.state === "in") {
    const { signal, pick } = liveSignal(base, summary);
    const liveLines = live?.lines ?? [];
    const goalProbabilities: Record<number, number> = {};
    for (const line of GOAL_LINES) {
      goalProbabilities[line] = liveLines.find((l) => l.line === line)?.probability ?? 0;
    }
    const markets: Pick[] = [
      ...(live
        ? [
            { market: "1X2", label: `MS 1 · ${home.shortName}`, probability: live.homeWin, confidence: pick.confidence },
            { market: "1X2", label: "MS X", probability: live.draw, confidence: pick.confidence },
            { market: "1X2", label: `MS 2 · ${away.shortName}`, probability: live.awayWin, confidence: pick.confidence },
          ]
        : []),
      ...GOAL_LINES.map((line) => ({
        market: "Gol",
        label: `${line} Üst`,
        probability: goalProbabilities[line] ?? 0,
        confidence: pick.confidence,
      })).filter((option) => option.probability > 0),
      ...(cornerPick
        ? [{ market: "Korner", label: cornerPick.label, probability: cornerPick.probability, confidence: pick.confidence }]
        : []),
    ].sort((a, b) => b.probability - a.probability);

    return {
      ...base,
      signal,
      pick,
      cornerEstimate: cornerExpected,
      corners: {
        home: summary?.homeStats.corners ?? null,
        away: summary?.awayStats.corners ?? null,
      },
      markets,
      cornerLines,
      cornerPick,
      goalSignal: null,
      goalRec: bestGoalLine(goalProbabilities),
      goalProb: { over15: goalProbabilities[1.5] ?? 0, over25: goalProbabilities[2.5] ?? 0 },
      firstHalf: firstHalfGoal(lambdaFromOver(goalProbabilities[2.5] ?? 0.5, 2.5)),
      odds: event.odds ?? null,
      teamStats: extras ? { home: extras.homeStats ?? null, away: extras.awayStats ?? null } : null,
      reliability: signal.score,
      goalScore: signal.score,
      cornerScore: signal.score,
      marketEdge: null,
    };
  }

  const pick = preMatchPick(prediction, event);
  const calibrated = calibrateGoals(prediction, event.odds ?? null);
  const goalRec = bestGoalLine({
    1.5: calibrated.over15,
    2.5: calibrated.over25,
    3.5: calibrated.over35,
  });
  const goalProbabilities = {
    1.5: calibrated.over15,
    2.5: calibrated.over25,
    3.5: calibrated.over35,
  };
  const firstHalf = firstHalfGoal(calibrated.lambda);
  const markets: Pick[] = [
    { market: "1X2", label: `MS 1 · ${home.shortName}`, probability: prediction.homeWin, confidence: prediction.confidence },
    { market: "1X2", label: "MS X", probability: prediction.draw, confidence: prediction.confidence },
    { market: "1X2", label: `MS 2 · ${away.shortName}`, probability: prediction.awayWin, confidence: prediction.confidence },
    { market: "Gol", label: "1.5 Üst", probability: calibrated.over15, confidence: prediction.confidence },
    { market: "Gol", label: "2.5 Üst", probability: calibrated.over25, confidence: prediction.confidence },
    { market: "Gol", label: "3.5 Üst", probability: calibrated.over35, confidence: prediction.confidence },
    { market: "Gol", label: "2.5 Alt", probability: 1 - calibrated.over25, confidence: prediction.confidence },
    { market: "KG", label: "Karşılıklı gol var", probability: prediction.btts, confidence: prediction.confidence },
    { market: "KG", label: "KG yok", probability: 1 - prediction.btts, confidence: prediction.confidence },
    ...(cornerPick
      ? [{ market: "Korner", label: cornerPick.label, probability: cornerPick.probability, confidence: prediction.confidence }]
      : []),
  ].sort((a, b) => b.probability - a.probability);

  return {
    ...base,
    signal: preMatchSignal(base, pick),
    pick,
    cornerEstimate: cornerExpected,
    corners: { home: null, away: null },
    markets,
    cornerLines,
    cornerPick,
    goalSignal: goalRec && goalRec.probability >= GOAL_SIGNAL_THRESHOLD ? goalRec : null,
    goalRec,
    goalProb: { over15: calibrated.over15, over25: calibrated.over25 },
    firstHalf,
    odds: event.odds ?? null,
    teamStats: extras ? { home: extras.homeStats ?? null, away: extras.awayStats ?? null } : null,
    reliability: reliabilityScore({
      goalProbability: goalRec?.probability ?? 0,
      cornerProbability: cornerPick?.probability ?? 0,
      confidence: prediction.confidence,
      homePlayed: extras?.homeStats?.played ?? 0,
      awayPlayed: extras?.awayStats?.played ?? 0,
      modelOver: calibrated.over25,
      marketOver: event.odds?.over ?? null,
    }),
    goalScore: goalScore({
      over15: calibrated.over15,
      over25: calibrated.over25,
      confidence: prediction.confidence,
      homePlayed: extras?.homeStats?.played ?? 0,
      awayPlayed: extras?.awayStats?.played ?? 0,
      modelOver: prediction.over25,
      marketOver: event.odds?.over ?? null,
    }),
    cornerScore: cornerScore({
      bestLine: cornerPick?.probability ?? 0,
      expected: cornerExpected,
      hasTeamStats: Boolean(extras?.homeStats && extras?.awayStats),
      confidence: prediction.confidence,
    }),
    marketEdge:
      event.odds && goalRec
        ? Math.round(
            (goalRec.probability -
              poissonOver(marketLambda(event.odds.totalLine, event.odds.over), goalRec.line)) *
              100,
          )
        : null,
  };
}

/** Piyasa olasılığından toplam gol beklentisi (lambda) çıkarımı */
function marketLambda(totalLine: number, overProbability: number): number {
  if (overProbability <= 0.02 || overProbability >= 0.98) return 2.6;
  let low = 0.3;
  let high = 6.5;
  for (let i = 0; i < 24; i += 1) {
    const mid = (low + high) / 2;
    if (poissonOver(mid, totalLine) < overProbability) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/** Gol üstü güveni: 1.5/2.5 yüzdeleri, model güveni, örneklem ve piyasa uzlaşması */
function goalScore(input: {
  over15: number;
  over25: number;
  confidence: number;
  homePlayed: number;
  awayPlayed: number;
  modelOver: number;
  marketOver: number | null;
}): number {
  const sample = Math.min(1, Math.min(input.homePlayed, input.awayPlayed) / 12);
  const agreement =
    input.marketOver === null ? 0.5 : 1 - Math.min(1, Math.abs(input.modelOver - input.marketOver) * 2.5);
  const raw =
    input.over15 * 44 +
    input.over25 * 26 +
    (input.confidence / 100) * 18 +
    sample * 7 +
    agreement * 5;
  return Math.min(98, Math.max(20, Math.round(raw)));
}

/** Korner üstü güveni: hat olasılığı, beklenen korner hacmi, gerçek takım verisi */
function cornerScore(input: {
  bestLine: number;
  expected: number;
  hasTeamStats: boolean;
  confidence: number;
}): number {
  const volume = Math.min(1, Math.max(0, (input.expected - 7) / 4.5));
  const raw =
    input.bestLine * 46 +
    volume * 26 +
    (input.hasTeamStats ? 14 : 4) +
    (input.confidence / 100) * 14;
  return Math.min(98, Math.max(20, Math.round(raw)));
}

/**
 * Güvenilirlik: gol önerisi yüzdesi, korner yüzdesi, model güveni, örneklem büyüklüğü
 * ve modelin piyasa ile uzlaşması birlikte değerlendirilir.
 */
function reliabilityScore(input: {
  goalProbability: number;
  cornerProbability: number;
  confidence: number;
  homePlayed: number;
  awayPlayed: number;
  modelOver: number;
  marketOver: number | null;
}): number {
  const sample = Math.min(1, Math.min(input.homePlayed, input.awayPlayed) / 12);
  const agreement =
    input.marketOver === null ? 0.5 : 1 - Math.min(1, Math.abs(input.modelOver - input.marketOver) * 2.5);
  const raw =
    input.goalProbability * 42 +
    input.cornerProbability * 18 +
    (input.confidence / 100) * 26 +
    sample * 8 +
    agreement * 6;
  return Math.min(99, Math.max(20, Math.round(raw)));
}

function clampScore(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}
