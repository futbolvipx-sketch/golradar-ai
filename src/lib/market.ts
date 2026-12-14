/* ==========================================================================
   Piyasa (bahis oranı) tarafı — değer (edge) hesabı
   ESPN/DraftKings oranları çoğu maçta farklı bir toplam çizgisinde gelir
   (ör. 3.5). Piyasanın ima ettiği λ'yı o çizgiden geri hesaplayıp bizim
   hattımızdaki (2.5 / İY 0.5) olasılığı türetiyoruz.
   ========================================================================== */

export interface MarketOddsLike {
  provider: string;
  /** Piyasanın toplam gol çizgisi (ör. 3.5) */
  totalLine: number;
  /** O çizgide "üst" olasılığı (0-1) */
  over: number;
}

/** Poisson: P(X > line) */
export function poissonOver(lambda: number, line: number): number {
  const k = Math.floor(line);
  let cumulative = 0;
  let term = Math.exp(-lambda);
  for (let i = 0; i <= k; i += 1) {
    if (i > 0) term *= lambda / i;
    cumulative += term;
  }
  return Math.min(0.995, Math.max(0.005, 1 - cumulative));
}

/** Verilen çizgide "üst" olasılığından Poisson λ'sını geri hesaplar. */
export function lambdaFromOverProb(probability: number, line: number): number {
  const target = Math.min(0.995, Math.max(0.005, probability));
  let low = 0.05;
  let high = 12;
  for (let i = 0; i < 40; i += 1) {
    const mid = (low + high) / 2;
    if (poissonOver(mid, line) < target) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

/**
 * Piyasanın ima ettiği olasılık — bizim hattımızda.
 * Oran yoksa ya da geçersizse null döner (uydurma yapılmaz).
 */
export function marketProbAtLine(odds: MarketOddsLike | null | undefined, line: number): number | null {
  if (!odds) return null;
  if (!Number.isFinite(odds.over) || odds.over <= 0.02 || odds.over >= 0.98) return null;
  if (!Number.isFinite(odds.totalLine) || odds.totalLine <= 0) return null;
  const lambda = lambdaFromOverProb(odds.over, odds.totalLine);
  return poissonOver(lambda, line);
}

/** Piyasanın ima ettiği "ilk yarıda en az 1 gol" olasılığı. */
export function marketFirstHalfProb(
  odds: MarketOddsLike | null | undefined,
  share: number,
): number | null {
  if (!odds) return null;
  if (!Number.isFinite(odds.over) || odds.over <= 0.02 || odds.over >= 0.98) return null;
  if (!Number.isFinite(odds.totalLine) || odds.totalLine <= 0) return null;
  const lambda = lambdaFromOverProb(odds.over, odds.totalLine);
  return Math.min(0.97, Math.max(0.03, 1 - Math.exp(-lambda * share)));
}

/** Model ile piyasa arasındaki fark (pozitif = bizim lehimize değer). */
export function edgeOf(model: number, market: number | null): number | null {
  if (market === null || !Number.isFinite(market)) return null;
  return model - market;
}
