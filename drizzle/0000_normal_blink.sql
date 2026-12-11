CREATE TABLE "matches" (
	"id" serial PRIMARY KEY NOT NULL,
	"league" varchar(64) DEFAULT 'Süper Lig' NOT NULL,
	"week" integer DEFAULT 1 NOT NULL,
	"home_team_id" integer NOT NULL,
	"away_team_id" integer NOT NULL,
	"kickoff" timestamp with time zone NOT NULL,
	"venue" varchar(96) DEFAULT '' NOT NULL,
	"status" varchar(16) DEFAULT 'scheduled' NOT NULL,
	"home_score" integer,
	"away_score" integer
);
--> statement-breakpoint
CREATE TABLE "predictions" (
	"id" serial PRIMARY KEY NOT NULL,
	"match_id" integer NOT NULL,
	"model_version" varchar(32) NOT NULL,
	"home_win" real NOT NULL,
	"draw" real NOT NULL,
	"away_win" real NOT NULL,
	"expected_home_goals" real NOT NULL,
	"expected_away_goals" real NOT NULL,
	"over_25" real NOT NULL,
	"btts" real NOT NULL,
	"confidence" integer NOT NULL,
	"insight" text DEFAULT '' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "teams" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" varchar(64) NOT NULL,
	"name" varchar(96) NOT NULL,
	"short_name" varchar(8) NOT NULL,
	"league" varchar(64) DEFAULT 'Süper Lig' NOT NULL,
	"attack" real NOT NULL,
	"defense" real NOT NULL,
	"form" varchar(5) NOT NULL,
	"tempo" real DEFAULT 50 NOT NULL,
	"set_piece" real DEFAULT 50 NOT NULL,
	"discipline" real DEFAULT 50 NOT NULL,
	"accent" varchar(16) DEFAULT '#34d399' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_home_team_id_teams_id_fk" FOREIGN KEY ("home_team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "matches" ADD CONSTRAINT "matches_away_team_id_teams_id_fk" FOREIGN KEY ("away_team_id") REFERENCES "public"."teams"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "predictions" ADD CONSTRAINT "predictions_match_id_matches_id_fk" FOREIGN KEY ("match_id") REFERENCES "public"."matches"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "matches_fixture_idx" ON "matches" USING btree ("home_team_id","away_team_id","kickoff");--> statement-breakpoint
CREATE UNIQUE INDEX "predictions_match_idx" ON "predictions" USING btree ("match_id");--> statement-breakpoint
CREATE UNIQUE INDEX "teams_slug_idx" ON "teams" USING btree ("slug");