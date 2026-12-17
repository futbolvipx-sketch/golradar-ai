/* Kupon tipleri ve etiketleri — istemci (tarayıcı) tarafında da kullanılabilir.
   Burada node modülü import edilmez. */

export type SelectionType = "over25" | "corner75" | "ht05";

export const SELECTION_TYPES: SelectionType[] = ["over25", "corner75", "ht05"];

export const SELECTION_LABEL: Record<SelectionType, string> = {
  over25: "2.5 Üst Gol",
  corner75: "7.5 Üst Korner",
  ht05: "İY 0.5 Üst Gol",
};

export const SELECTION_SHORT: Record<SelectionType, string> = {
  over25: "2.5 Üst Gol",
  corner75: "Korner 7.5 Üst",
  ht05: "İY 0.5 Üst",
};

/**
 * Kuponlar karışık değildir: her dönem için ayrı "Gol Kuponu" (yalnız 2.5 üst gol)
 * ve "Korner Kuponu" (yalnız 7.5 üst korner) hazırlanır.
 */
export type CouponKind = "goal" | "corner" | "ht05";

/** Her türden TEK kupon: gol, korner ve İY 0.5. Başka kupon üretilmez. */
export const COUPON_KINDS: CouponKind[] = ["goal", "corner", "ht05"];

/** Her tür kuponda üç ayrı maç; model olasılığı kombinasyon olasılığı değildir. */
export const COUPON_SIZE = 3;

export const COUPON_KIND_LABEL: Record<CouponKind, string> = {
  goal: "Gol Kuponu",
  corner: "Korner Kuponu",
  ht05: "İY 0.5 Üst Kuponu",
};

export const COUPON_KIND_SHORT: Record<CouponKind, string> = {
  goal: "2.5 ÜST GOL",
  corner: "7.5 ÜST KORNER",
  ht05: "İY 0.5 ÜST",
};

export const COUPON_KIND_SELECTION: Record<CouponKind, SelectionType> = {
  goal: "over25",
  corner: "corner75",
  ht05: "ht05",
};

export type RiskLevel = "Düşük" | "Orta" | "Yüksek";
export type SelectionOutcome = "pending" | "hit" | "miss" | "void";
export type CouponStatus = "new" | "started" | "completed";
export type CouponResult = "pending" | "won" | "lost" | "void";

export interface CouponSelection {
  matchId: string;
  leagueSlug: string;
  home: string;
  away: string;
  league: string;
  kickoff: string;
  type: SelectionType;
  label: string;
  /** 0-1 arası tahmini gerçekleşme olasılığı */
  probability: number;
  /** Piyasanın (DraftKings/ESPN) ima ettiği olasılık — oran yoksa null */
  marketProbability: number | null;
  /** model − piyasa (pozitif = değer). Piyasa yoksa null */
  edge: number | null;
  /** Maç başlamadan hemen önceki piyasa olasılığı (CLV takibi) */
  closeProbability?: number | null;
  /** 0-100 güven seviyesi */
  confidence: number;
  risk: RiskLevel;
  analysis: string;
  /** Değerlendirme */
  outcome: SelectionOutcome;
  /** Gerçekleşen sonuç metni (ör. "3 gol", "11 korner", "İY 1 gol") */
  actual: string | null;
  state: "pre" | "in" | "post";
  minute: number | null;
  score: string | null;
}

export interface Coupon {
  id: string;
  number: number;
  /** Kupon türü: yalnız gol ya da yalnız korner */
  kind: CouponKind;
  dateKey: string;
  periodIndex: number;
  periodLabel: string;
  createdAt: string;
  manualStartAt: string | null;
  selections: CouponSelection[];
  status: CouponStatus;
  result: CouponResult;
  reason: string | null;
  /** Kuponun birleşik olasılığı (seçimlerin çarpımı) */
  probability: number;
  /** Kuponu üreten model sürümü */
  modelVersion?: string;
}

export interface NotificationItem {
  id: string;
  kind: "new" | "started" | "result";
  title: string;
  body: string;
  at: string;
  couponId: string;
}
/* ---------------------- KARIŞIK TAHMİNLER (v21) ------------------------- */

/** Karışık tahmin pazarları — hepsi sonuçtan (skordan) notlanabilir */
export type MixedMarket = "over25" | "over15" | "btts" | "home15" | "away15";

export const MIXED_LABEL: Record<MixedMarket, string> = {
  over25: "MAÇ TOPLAMI 2.5 ÜST",
  over15: "MAÇ TOPLAMI 1.5 ÜST",
  btts: "KG VAR",
  home15: "EV SAHİBİ 1.5 ÜST",
  away15: "DEPLASMAN 1.5 ÜST",
};

export const MIXED_LONG: Record<MixedMarket, string> = {
  over25: "maç toplamı 2.5 üst gol",
  over15: "maç toplamı 1.5 üst gol",
  btts: "karşılıklı gol var",
  home15: "ev sahibi 1.5 üst gol",
  away15: "deplasman 1.5 üst gol",
};

export type MixedOutcome = "pending" | "hit" | "miss" | "void";

export interface MixedPick {
  id: string;
  dateKey: string;
  matchId: string;
  leagueSlug: string;
  league: string;
  home: string;
  away: string;
  /** ESPN takım armaları — eski kayıtlarda olmayabilir */
  homeLogo?: string;
  awayLogo?: string;
  kickoff: string;
  market: MixedMarket;
  label: string;
  /** Model olasılığı (0-1) */
  probability: number;
  confidence: number;
  outcome: MixedOutcome;
  /** "2-1" gibi gerçek skor (bitince) */
  actual: string | null;
  /** Başlama saati (İstanbul, "22:00") — sunucuda biçimlenir */
  kickoffTime?: string;
  state: "pre" | "in" | "post";
  createdAt: string;
}

export interface MixedStats {
  settled: number;
  hits: number;
  misses: number;
  /** 0-1, sonuçlanmış tahminlerde isabet oranı (yoksa null) */
  rate: number | null;
  firstDate: string | null;
  lastDate: string | null;
}

export interface MixedBoard {
  today: MixedPick[];
  history: MixedPick[];
  stats: MixedStats;
}
