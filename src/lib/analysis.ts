import type { EspnEvent, LeagueTable, MatchSummary } from "./espn";
import {
  adjustForLive,
  formToTurkish,
  predictMatch,
  teamRadar,
  type Prediction,
  type TeamStrength,
} from "./model";
import type { AnalyzedMatch, Pick, Signal, TeamView } from "./types";

const NEUTRAL = { attack: 1, defense: 1, winRate: 0.33, rank: 10, played: 0, goalsFor: 0, goalsAgainst: 0 };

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

  return {
    name,
    attack: row.attack,
    defense: row.defense,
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
  const pool = inWindow.length > 0 ? inWindow : viable;
  return [...pool].sort(
    (a, b) =>
      Math.abs(a.probability - window.target) - Math.abs(b.probability - window.target) ||
      b.probability - a.probability,
  )[0] as Pick;
}

function preMatchPick(prediction: Prediction, event: EspnEvent): Pick {
  const confidence = prediction.confidence;
  const options: Pick[] = [
    { market: "1X2", label: `MS 1 · ${event.home.team.shortName}`, probability: prediction.homeWin, confidence },
    { market: "1X2", label: "MS X", probability: prediction.draw, confidence },
    { market: "1X2", label: `MS 2 · ${event.away.team.shortName}`, probability: prediction.awayWin, confidence },
    { market: "Gol", label: "2.5 Üst", probability: prediction.over25, confidence },
    { market: "Gol", label: "2.5 Alt", probability: 1 - prediction.over25, confidence },
    { market: "KG", label: "Karşılıklı gol var", probability: prediction.btts, confidence },
  ];
  return choosePick(options, { min: 0.5, max: 0.86, target: 0.68 });
}

function liveSignal(
  match: Omit<AnalyzedMatch, "signal" | "pick" | "cornerEstimate" | "corners">,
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

  const pick = choosePick(pickOptions, { min: 0.45, max: 0.92, target: 0.7 });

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
  match: Omit<AnalyzedMatch, "signal" | "pick" | "cornerEstimate" | "corners">,
  pick: Pick,
): Signal {
  const xgTotal = match.prediction.xgHome + match.prediction.xgAway;
  return {
    score: match.prediction.confidence,
    title: pick.label,
    detail: `xG ${match.prediction.xgHome.toFixed(2)} – ${match.prediction.xgAway.toFixed(2)} · ${Math.round(
      match.prediction.over25 * 100,
    )}% 2.5 üst · toplam ${xgTotal.toFixed(1)}`,
    tone: match.prediction.confidence >= 72 ? "hot" : match.prediction.confidence >= 55 ? "warm" : "calm",
  };
}

function cornerEstimate(
  match: Omit<AnalyzedMatch, "signal" | "pick" | "cornerEstimate" | "corners">,
  summary: MatchSummary | null,
): number {
  const homeCorners = summary?.homeStats.corners ?? 0;
  const awayCorners = summary?.awayStats.corners ?? 0;
  const observed = homeCorners + awayCorners;

  const strengthFactor =
    (match.home.strength.attack + match.away.strength.attack) / 2 +
    (2 - (match.home.strength.defense + match.away.strength.defense) / 2) * 0.15;

  const baseline = 8.6 + (strengthFactor - 1) * 3.4;

  if (match.state === "pre") return Math.round(baseline * 2) / 2;

  const minute = Math.max(5, match.minute ?? 45);
  const expectedRemaining = (baseline * (90 - minute)) / 90;
  return Math.round((observed + expectedRemaining) * 2) / 2;
}

export function analyzeEvent(
  event: EspnEvent,
  table: LeagueTable,
  summary: MatchSummary | null,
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
  } satisfies Omit<AnalyzedMatch, "signal" | "pick" | "cornerEstimate" | "corners">;

  if (event.state === "in") {
    const { signal, pick } = liveSignal(base, summary);
    return {
      ...base,
      signal,
      pick,
      cornerEstimate: cornerEstimate(base, summary),
      corners: {
        home: summary?.homeStats.corners ?? null,
        away: summary?.awayStats.corners ?? null,
      },
    };
  }

  const pick = preMatchPick(prediction, event);
  return {
    ...base,
    signal: preMatchSignal(base, pick),
    pick,
    cornerEstimate: cornerEstimate(base, null),
    corners: { home: null, away: null },
  };
}

function clampScore(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, Math.round(value)));
}
