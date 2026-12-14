import { LEAGUES } from "./espn";

/* ==========================================================================
   LİG AĞIRLIĞI
   Dünya skorboard'u hazırlık/şov maçlarını da getiriyor; bu maçların
   istatistiksel güvenilirliği düşük. Ağırlık yalnız SIRALAMAYI etkiler —
   olasılıklar olduğu gibi kalır, hazırlık maçı ise kupona hiç alınmaz.
   ========================================================================== */

/** Hazırlık / dostluk / şov maçları */
const FRIENDLY_PATTERN =
  /friendl|exhibition|hazırlık|hazirlik|amichevol|amistoso|freundschaft|\bpre[\s-]?season\b|\bpreseason\b/i;

export interface LeagueLike {
  slug: string;
  name?: string;
  shortName?: string;
}

/** Hazırlık maçı mı? (ad, kısa ad veya slug üzerinden) */
export function isFriendlyLeague(league: LeagueLike): boolean {
  const haystack = `${league.slug} ${league.name ?? ""} ${league.shortName ?? ""}`;
  return FRIENDLY_PATTERN.test(haystack);
}

const TIER_BY_SLUG = new Map(LEAGUES.map((league) => [league.slug, league.tier]));

/** 1. Lig ağırlıkları: takip edilen 5 büyük lig en yüksek, hazırlık 0. */
const TIER_1_WEIGHT = 1;
const TIER_2_WEIGHT = 0.9;
const OTHER_WEIGHT = 0.82;
const CUP_WEIGHT = 0.95;

const BIG_FIVE = new Set(["eng.1", "esp.1", "ger.1", "ita.1", "fra.1"]);
const CUP_PATTERN = /uefa|conmebol|concacaf|afc\.|caf\.|cup|copa|kupa|trophy|super\s?cup/i;

/**
 * Seçim sıralamasında kullanılan lig ağırlığı (0-1).
 * Hazırlık maçları 0 → kupona alınmaz.
 */
export function leagueWeight(league: LeagueLike): number {
  if (isFriendlyLeague(league)) return 0;
  if (BIG_FIVE.has(league.slug)) return TIER_1_WEIGHT;
  if (CUP_PATTERN.test(`${league.slug} ${league.name ?? ""}`)) return CUP_WEIGHT;
  const tier = TIER_BY_SLUG.get(league.slug);
  if (tier === 1) return 0.96;
  if (tier === 2) return TIER_2_WEIGHT;
  return OTHER_WEIGHT;
}
