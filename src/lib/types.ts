import type { Prediction, RadarAxis } from "./model";

export type MatchStatus = "scheduled" | "live" | "finished";

export interface TeamView {
  id: number;
  slug: string;
  name: string;
  shortName: string;
  league: string;
  attack: number;
  defense: number;
  form: string;
  tempo: number;
  setPiece: number;
  discipline: number;
  accent: string;
  radar: RadarAxis[];
}

export interface MatchView {
  id: number;
  slug: string;
  league: string;
  week: number;
  kickoff: string;
  venue: string;
  status: MatchStatus;
  homeScore: number | null;
  awayScore: number | null;
  home: TeamView;
  away: TeamView;
  prediction: Prediction;
}

export interface LeaguePulse {
  matchCount: number;
  avgGoals: number;
  avgConfidence: number;
  highConfidenceCount: number;
  topPick: { label: string; prob: number; match: string } | null;
}
