/* Kupon tipleri ve etiketleri — istemci (tarayıcı) tarafında da kullanılabilir.
   Burada node modülü import edilmez. */

export type SelectionType = "over25" | "corner75" | "ht05" | "htCorner35";
export type ActiveSelectionType = Exclude<SelectionType, "over25" | "ht05">;

export const SELECTION_TYPES: ActiveSelectionType[] = ["corner75", "htCorner35"];

export const SELECTION_LABEL: Record<SelectionType, string> = {
  over25: "2.5 Üst Gol", // eski kayıtları okuyabilmek için tutulur
  corner75: "7.5 Üst Korner",
  ht05: "İY 0.5 Üst Gol",
  htCorner35: "İY 3.5 Üst Korner",
};

export const SELECTION_SHORT: Record<SelectionType, string> = {
  over25: "2.5 Üst Gol",
  corner75: "Korner 7.5 Üst",
  ht05: "İY 0.5 Üst",
  htCorner35: "İY 3.5 Üst Korner",
};

/**
 * Aktif kupon türleri. "goal" yalnızca eski kayıtları okuyabilmek için korunur.
 */
export type CouponKind = "goal" | "corner" | "ht05" | "htCorner35";
export type ActiveCouponKind = Exclude<CouponKind, "goal" | "ht05">;

/** Yalnız bu iki kupon türü üretilir ve gösterilir. */
export const COUPON_KINDS: ActiveCouponKind[] = ["corner", "htCorner35"];

/** Her kuponda en fazla dört ayrı maç; uygun maç sayısı azsa kupon eksik kalabilir. */
export const COUPON_SIZE = 4;

export const COUPON_KIND_LABEL: Record<CouponKind, string> = {
  goal: "Gol Kuponu",
  corner: "Korner Kuponu",
  ht05: "İY 0.5 Üst Kuponu",
  htCorner35: "İY 3.5 Üst Korner Kuponu",
};

export const COUPON_KIND_SHORT: Record<CouponKind, string> = {
  goal: "2.5 ÜST GOL",
  corner: "7.5 ÜST KORNER",
  ht05: "İY 0.5 ÜST",
  htCorner35: "İY 3.5 KORNER",
};

export const COUPON_KIND_SELECTION: Record<CouponKind, SelectionType> = {
  goal: "over25",
  corner: "corner75",
  ht05: "ht05",
  htCorner35: "htCorner35",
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
  /** Seçim olasılıklarının çarpımına dayalı yaklaşık kupon olasılığı */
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
