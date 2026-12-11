import {
  integer,
  pgTable,
  real,
  serial,
  text,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/pg-core";

/**
 * GOL RADAR AI — veri modeli
 * Takımların hücum/savunma katsayıları Poisson tabanlı tahmin motorunun girdisidir.
 */
export const teams = pgTable(
  "teams",
  {
    id: serial("id").primaryKey(),
    slug: varchar("slug", { length: 64 }).notNull(),
    name: varchar("name", { length: 96 }).notNull(),
    shortName: varchar("short_name", { length: 8 }).notNull(),
    league: varchar("league", { length: 64 }).notNull().default("Süper Lig"),
    /** Maç başına atılan gol beklentisi (lig ortalamasına göre katsayı, 0.4 - 2.2) */
    attack: real("attack").notNull(),
    /** Maç başına yenilen gol katsayısı (düşük = iyi savunma) */
    defense: real("defense").notNull(),
    /** Son 5 maç formu: G(galibiyet) B(beraberlik) M(mağlubiyet), örn. "GGBMG" */
    form: varchar("form", { length: 5 }).notNull(),
    tempo: real("tempo").notNull().default(50),
    setPiece: real("set_piece").notNull().default(50),
    discipline: real("discipline").notNull().default(50),
    accent: varchar("accent", { length: 16 }).notNull().default("#34d399"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("teams_slug_idx").on(table.slug)],
);

export const matches = pgTable(
  "matches",
  {
    id: serial("id").primaryKey(),
    league: varchar("league", { length: 64 }).notNull().default("Süper Lig"),
    week: integer("week").notNull().default(1),
    homeTeamId: integer("home_team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    awayTeamId: integer("away_team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    kickoff: timestamp("kickoff", { withTimezone: true }).notNull(),
    venue: varchar("venue", { length: 96 }).notNull().default(""),
    /** scheduled | live | finished */
    status: varchar("status", { length: 16 }).notNull().default("scheduled"),
    homeScore: integer("home_score"),
    awayScore: integer("away_score"),
  },
  (table) => [
    uniqueIndex("matches_fixture_idx").on(
      table.homeTeamId,
      table.awayTeamId,
      table.kickoff,
    ),
  ],
);

/**
 * Tahmin anlık görüntüsü (snapshot). Motor her istekte yeniden hesaplar;
 * bu tablo model sürümü + üretim anındaki çıktıyı saklar (audit/geriye dönük test).
 */
export const predictions = pgTable(
  "predictions",
  {
    id: serial("id").primaryKey(),
    matchId: integer("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    modelVersion: varchar("model_version", { length: 32 }).notNull(),
    homeWin: real("home_win").notNull(),
    draw: real("draw").notNull(),
    awayWin: real("away_win").notNull(),
    expectedHomeGoals: real("expected_home_goals").notNull(),
    expectedAwayGoals: real("expected_away_goals").notNull(),
    over25: real("over_25").notNull(),
    btts: real("btts").notNull(),
    confidence: integer("confidence").notNull(),
    insight: text("insight").notNull().default(""),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [uniqueIndex("predictions_match_idx").on(table.matchId)],
);

export type TeamRow = typeof teams.$inferSelect;
export type MatchRow = typeof matches.$inferSelect;
export type PredictionRow = typeof predictions.$inferSelect;
