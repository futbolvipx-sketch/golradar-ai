import type { EspnLeague, LiveEvent, LiveTeamStats } from "./espn";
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
  source: "espn";
  matches: AnalyzedMatch[];
  leagues: LeagueSummary[];
  stats: HeroStats;
  /** Veri kaynağına ulaşılamadıysa true */
  degraded?: boolean;
}
