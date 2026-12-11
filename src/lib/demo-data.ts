/**
 * Demo veri seti — DATABASE_URL yoksa (veya DB'ye ulaşılamıyorsa) uygulama bununla çalışır.
 * Aynı set `npm run db:seed` ile PostgreSQL'e yazılır; iki yol tek kaynaktan beslenir.
 * NOT: Rakamlar demo amaçlıdır, gerçek bahis/tahmin tavsiyesi değildir.
 */

export interface DemoTeam {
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
}

export interface DemoFixture {
  homeSlug: string;
  awaySlug: string;
  /** Şu andan itibaren saat cinsinden başlama zamanı (negatif = geçmiş) */
  offsetHours: number;
  week: number;
  venue: string;
  status: "scheduled" | "live" | "finished";
  homeScore: number | null;
  awayScore: number | null;
}

export const DEMO_TEAMS: DemoTeam[] = [
  {
    slug: "galatasaray",
    name: "Galatasaray",
    shortName: "GS",
    league: "Süper Lig",
    attack: 1.86,
    defense: 0.72,
    form: "GGGBG",
    tempo: 68,
    setPiece: 76,
    discipline: 63,
    accent: "#f59e0b",
  },
  {
    slug: "fenerbahce",
    name: "Fenerbahçe",
    shortName: "FB",
    league: "Süper Lig",
    attack: 1.94,
    defense: 0.79,
    form: "GBGGG",
    tempo: 74,
    setPiece: 71,
    discipline: 57,
    accent: "#3b82f6",
  },
  {
    slug: "besiktas",
    name: "Beşiktaş",
    shortName: "BJK",
    league: "Süper Lig",
    attack: 1.51,
    defense: 0.96,
    form: "MGBGB",
    tempo: 64,
    setPiece: 67,
    discipline: 52,
    accent: "#e5e7eb",
  },
  {
    slug: "trabzonspor",
    name: "Trabzonspor",
    shortName: "TS",
    league: "Süper Lig",
    attack: 1.47,
    defense: 0.88,
    form: "BGGMB",
    tempo: 61,
    setPiece: 73,
    discipline: 67,
    accent: "#60a5fa",
  },
  {
    slug: "basaksehir",
    name: "Başakşehir",
    shortName: "IBFK",
    league: "Süper Lig",
    attack: 1.34,
    defense: 0.92,
    form: "GMBGG",
    tempo: 57,
    setPiece: 63,
    discipline: 72,
    accent: "#f97316",
  },
  {
    slug: "konyaspor",
    name: "Konyaspor",
    shortName: "KON",
    league: "Süper Lig",
    attack: 1.19,
    defense: 0.97,
    form: "BGMGB",
    tempo: 55,
    setPiece: 69,
    discipline: 75,
    accent: "#22c55e",
  },
  {
    slug: "samsunspor",
    name: "Samsunspor",
    shortName: "SAM",
    league: "Süper Lig",
    attack: 1.29,
    defense: 0.94,
    form: "GGMBG",
    tempo: 66,
    setPiece: 61,
    discipline: 58,
    accent: "#ef4444",
  },
  {
    slug: "antalyaspor",
    name: "Antalyaspor",
    shortName: "ANT",
    league: "Süper Lig",
    attack: 1.12,
    defense: 1.06,
    form: "MGBGM",
    tempo: 53,
    setPiece: 58,
    discipline: 64,
    accent: "#38bdf8",
  },
  {
    slug: "alanyaspor",
    name: "Alanyaspor",
    shortName: "ALN",
    league: "Süper Lig",
    attack: 1.1,
    defense: 1.01,
    form: "BMGGB",
    tempo: 59,
    setPiece: 66,
    discipline: 61,
    accent: "#a78bfa",
  },
  {
    slug: "kasimpasa",
    name: "Kasımpaşa",
    shortName: "KSM",
    league: "Süper Lig",
    attack: 1.04,
    defense: 1.13,
    form: "MBGMB",
    tempo: 62,
    setPiece: 55,
    discipline: 49,
    accent: "#f472b6",
  },
];

export const DEMO_FIXTURES: DemoFixture[] = [
  {
    homeSlug: "galatasaray",
    awaySlug: "fenerbahce",
    offsetHours: 26,
    week: 14,
    venue: "RAMS Park",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "konyaspor",
    awaySlug: "trabzonspor",
    offsetHours: 44,
    week: 14,
    venue: "Konya Büyükşehir Stadyumu",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "besiktas",
    awaySlug: "samsunspor",
    offsetHours: 50,
    week: 14,
    venue: "Tüpraş Stadyumu",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "basaksehir",
    awaySlug: "antalyaspor",
    offsetHours: 68,
    week: 14,
    venue: "Fatih Terim Stadyumu",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "alanyaspor",
    awaySlug: "kasimpasa",
    offsetHours: 74,
    week: 14,
    venue: "Bahçeşehir Okulları Stadyumu",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "trabzonspor",
    awaySlug: "galatasaray",
    offsetHours: 170,
    week: 15,
    venue: "Papara Park",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "fenerbahce",
    awaySlug: "konyaspor",
    offsetHours: 194,
    week: 15,
    venue: "Şükrü Saracoğlu",
    status: "scheduled",
    homeScore: null,
    awayScore: null,
  },
  {
    homeSlug: "samsunspor",
    awaySlug: "besiktas",
    offsetHours: -2,
    week: 13,
    venue: "Samsun 19 Mayıs",
    status: "live",
    homeScore: 1,
    awayScore: 1,
  },
  {
    homeSlug: "antalyaspor",
    awaySlug: "alanyaspor",
    offsetHours: -30,
    week: 13,
    venue: "Corendon Airlines Park",
    status: "finished",
    homeScore: 2,
    awayScore: 0,
  },
  {
    homeSlug: "kasimpasa",
    awaySlug: "basaksehir",
    offsetHours: -52,
    week: 13,
    venue: "Recep Tayyip Erdoğan Stadyumu",
    status: "finished",
    homeScore: 1,
    awayScore: 3,
  },
];
