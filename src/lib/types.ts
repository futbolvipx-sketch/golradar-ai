import type { EspnLeague, EspnOdds, LiveEvent, LiveTeamStats, TeamSeasonStats } from "./espn";
import type { LiveAdjustment, Prediction, RadarAxis, TeamStrength } from "./model";

export type MatchState = "pre" | "in" | "post";

export interface TeamView {
  id: string;
  name: string;
  shortName: string;
  abbreviation: string;
  logo: string;
  color: string;
  score: number;
  /** ESPN form: "WDLWL" */
  form: string;
  radar: RadarAxis[];
  strength: TeamStrength;
  stats: LiveTeamStats | null;
}

export interface Pick {
  market: string;
  label: string;
  probability: number;
  confidence: number;
}

/** Korner üst hattı (sadece "üst" — alt korner önerilmez) */
export interface CornerLine {
  line: number;
  probability: number;
  label: string;
}

/** Gol sinyali: 1.5 / 2.5 / 3.5 üst hatlarından en güveniliri */
export interface GoalSignal {
  line: number;
  probability: number;
  label: string;
}

export interface Signal {
  score: number;
  title: string;
  detail: string;
  tone: "hot" | "warm" | "calm";
}

export interface AnalyzedMatch {
  id: string;
  slug: string;
  league: EspnLeague;
  kickoff: string;
  state: MatchState;
  statusDetail: string;
  clock: string;
  minute: number | null;
  venue: string;
  broadcast: string;
  home: TeamView;
  away: TeamView;
  prediction: Prediction;
  live: LiveAdjustment | null;
  events: LiveEvent[];
  pick: Pick;
  signal: Signal;
  cornerEstimate: number;
  corners: { home: number | null; away: number | null };
  /** Tüm piyasalar (yüzdeye göre azalan) */
  markets: Pick[];
  /** En güvenilir korner üst hattı */
  cornerPick: CornerLine | null;
  /** Korner üst hatları (yalnızca üst) */
  cornerLines: CornerLine[];
  /** Gol sinyali: %75 eşiğini geçen en güvenilir üst hat */
  goalSignal: GoalSignal | null;
  /** Maç önü gol önerisi (eşik gözetmeden en güvenilir üst hat) */
  goalRec: GoalSignal | null;
  /** Piyasa ile harmanlanmış 1.5 / 2.5 üst olasılıkları */
  goalProb: { over15: number; over25: number };
  /** İlk yarı gol olasılıkları: en az 1 gol, 1.5 üst (2+ gol) ve ilk yarı beklentisi */
  firstHalf: { probability: number; over05: number; over15: number; lambda: number };
  /** Piyasa oranlarından çıkarılmış olasılıklar */
  odds: EspnOdds | null;
  /** Sezon korner/şut istatistikleri (yalnızca maç önü zenginleştirmede) */
  teamStats: { home: TeamSeasonStats | null; away: TeamSeasonStats | null } | null;
  /** 0-100 güvenilirlik skoru (örneklem + piyasa uzlaşması dahil) */
  reliability: number;
  /** 0-100 gol üstü güveni (1.5 / 2.5) */
  goalScore: number;
  /** 0-100 korner üstü güveni */
  cornerScore: number;
  /** Model ile piyasa arasındaki fark (puan) */
  marketEdge: number | null;
}

export interface AlertItem {
  id: string;
  home: string;
  away: string;
  league: string;
  label: string;
  probability: number;
  minute: number | null;
  state: MatchState;
  kickoff: string;
}

export interface PickResult {
  key: string;
  dateKey: string;
  matchId: string;
  title: string;
  league: string;
  pickLabel: string;
  market: string;
  probability: number;
  confidence: number;
  outcome: "hit" | "miss" | "pending";
  score: string;
}

export interface LeagueSummary {
  slug: string;
  name: string;
  shortName: string;
  country: string;
  flag: string;
  matches: number;
  live: number;
}

export interface HeroStats {
  analyzed: number;
  live: number;
  upcoming: number;
  finished: number;
  avgConfidence: number;
  hitRate: number | null;
  winners: number;
  pending: number;
}

export interface TodayFeed {
  dateKey: string;
  dateLabel: string;
  generatedAt: string;
  source: "espn" | "sportmonks";
  matches: AnalyzedMatch[];
  leagues: LeagueSummary[];
  stats: HeroStats;
  /** Veri kaynağına ulaşılamadıysa true */
  degraded?: boolean;
}
