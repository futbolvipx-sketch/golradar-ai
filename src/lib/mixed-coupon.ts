import type { AnalyzedMatch } from "./types";

export type MixedCouponMarket = "goals25" | "corners85" | "yellowCards35";

export interface MixedCouponSelection {
  market: MixedCouponMarket;
  label: string;
  matchId: string;
  leagueSlug: string;
  league: string;
  home: string;
  away: string;
  kickoff: string;
  probability: number;
  evidence: string;
}

export interface MixedCoupon {
  selections: MixedCouponSelection[];
  probability: number;
  missingMarkets: MixedCouponMarket[];
  reason: string | null;
}

const MARKET_LABEL: Record<MixedCouponMarket, string> = {
  goals25: "2.5 Üst Gol",
  corners85: "8.5 Üst Korner",
  yellowCards35: "3.5 Üst Sarı Kart",
};

interface Candidate {
  match: AnalyzedMatch;
  market: MixedCouponMarket;
  probability: number;
  evidence: string;
}

function poissonOver(mean: number, line: number): number {
  if (!Number.isFinite(mean) || mean <= 0) return 0;
  const k = Math.floor(line);
  let term = Math.exp(-mean);
  let cumulative = term;
  for (let i = 1; i <= k; i += 1) {
    term *= mean / i;
    cumulative += term;
  }
  return Math.max(0, Math.min(0.99, 1 - cumulative));
}

function isFriendly(match: AnalyzedMatch): boolean {
  return /friendly|club friendlies|dostluk/i.test(`${match.league.name} ${match.league.shortName}`);
}

function candidatesFor(matches: AnalyzedMatch[]): Record<MixedCouponMarket, Candidate[]> {
  const result: Record<MixedCouponMarket, Candidate[]> = {
    goals25: [],
    corners85: [],
    yellowCards35: [],
  };

  for (const match of matches) {
    if (match.state !== "pre" || isFriendly(match)) continue;

    const goalProbability = match.goalProb.over25;
    if (Number.isFinite(goalProbability) && goalProbability > 0 && goalProbability < 1) {
      result.goals25.push({
        match,
        market: "goals25",
        probability: goalProbability,
        evidence: "Maç önü gol modeli",
      });
    }

    const cornerProbability = poissonOver(match.cornerEstimate, 8.5);
    if (Number.isFinite(cornerProbability) && cornerProbability > 0) {
      result.corners85.push({
        match,
        market: "corners85",
        probability: cornerProbability,
        evidence: `Beklenen maç korneri: ${match.cornerEstimate.toFixed(1)}`,
      });
    }

    const homeStats = match.teamStats?.home;
    const awayStats = match.teamStats?.away;
    if (
      homeStats && awayStats &&
      homeStats.played >= 3 && awayStats.played >= 3 &&
      homeStats.yellowCards > 0 && awayStats.yellowCards > 0
    ) {
      const homeRate = homeStats.yellowCards / homeStats.played;
      const awayRate = awayStats.yellowCards / awayStats.played;
      const expectedCards = homeRate + awayRate;
      const probability = poissonOver(expectedCards, 3.5);
      if (probability > 0) {
        result.yellowCards35.push({
          match,
          market: "yellowCards35",
          probability,
          evidence: `Takım sezon kart ortalamaları · beklenen toplam ${expectedCards.toFixed(1)}`,
        });
      }
    }
  }

  for (const list of Object.values(result)) list.sort((a, b) => b.probability - a.probability);
  return result;
}

/**
 * Her marketten bir, üç ayrı maç seçer. Sarı kart verisi eksikse kupon
 * üretmez; sabit/uydurma istatistikle seçimi tamamlamaz.
 */
export function buildMixedCoupon(matches: AnalyzedMatch[], excludedMatchIds: string[] = []): MixedCoupon {
  const excluded = new Set(excludedMatchIds);
  const grouped = candidatesFor(matches.filter((match) => !excluded.has(match.id)));
  const markets: MixedCouponMarket[] = ["goals25", "corners85", "yellowCards35"];
  const missingMarkets = markets.filter((market) => grouped[market].length === 0);
  if (missingMarkets.length > 0) return { selections: [], probability: 0, missingMarkets, reason: null };

  const top = (market: MixedCouponMarket) => grouped[market].slice(0, 20);
  let best: Candidate[] | null = null;
  let bestProduct = -1;
  for (const goals of top("goals25")) {
    for (const corners of top("corners85")) {
      if (corners.match.id === goals.match.id) continue;
      for (const cards of top("yellowCards35")) {
        if (cards.match.id === goals.match.id || cards.match.id === corners.match.id) continue;
        const product = goals.probability * corners.probability * cards.probability;
        if (product > bestProduct) {
          best = [goals, corners, cards];
          bestProduct = product;
        }
      }
    }
  }

  if (!best) return { selections: [], probability: 0, missingMarkets: [], reason: "Üç farklı maç için uygun seçim eşleştirilemedi." };
  const selections = best.map((candidate) => ({
    market: candidate.market,
    label: MARKET_LABEL[candidate.market],
    matchId: candidate.match.id,
    leagueSlug: candidate.match.league.slug,
    league: `${candidate.match.league.flag} ${candidate.match.league.shortName}`,
    home: candidate.match.home.shortName,
    away: candidate.match.away.shortName,
    kickoff: candidate.match.kickoff,
    probability: Math.round(candidate.probability * 1000) / 1000,
    evidence: candidate.evidence,
  }));
  return {
    selections,
    probability: Math.round(bestProduct * 1000) / 1000,
    missingMarkets: [],
    reason: null,
  };
}

export function mixedMarketName(market: MixedCouponMarket): string {
  return MARKET_LABEL[market];
}
