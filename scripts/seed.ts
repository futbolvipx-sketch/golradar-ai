import { sql } from "drizzle-orm";

import { closeDb, getDb } from "../src/db/client";
import { matches, predictions, teams } from "../src/db/schema";
import { DEMO_FIXTURES, DEMO_TEAMS } from "../src/lib/demo-data";
import { MODEL_VERSION, predictMatch } from "../src/lib/model";

/**
 * Demo veri setini PostgreSQL'e yazar.
 * Kullanım: DATABASE_URL=... npm run db:seed
 * Idempotent: önce mevcut kayıtları temizler (TRUNCATE ... RESTART IDENTITY).
 */
async function main() {
  if (!process.env.DATABASE_URL) {
    console.error("DATABASE_URL tanımlı değil. Örn:");
    console.error('export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"');
    process.exit(1);
  }

  const db = getDb();
  console.log("→ Tablolar temizleniyor...");
  await db.execute(
    sql`TRUNCATE TABLE predictions, matches, teams RESTART IDENTITY CASCADE`,
  );

  console.log(`→ ${DEMO_TEAMS.length} takım yazılıyor...`);
  const insertedTeams = await db
    .insert(teams)
    .values(
      DEMO_TEAMS.map((team) => ({
        slug: team.slug,
        name: team.name,
        shortName: team.shortName,
        league: team.league,
        attack: team.attack,
        defense: team.defense,
        form: team.form,
        tempo: team.tempo,
        setPiece: team.setPiece,
        discipline: team.discipline,
        accent: team.accent,
      })),
    )
    .returning();

  const bySlug = new Map(insertedTeams.map((team) => [team.slug, team]));

  console.log(`→ ${DEMO_FIXTURES.length} maç yazılıyor...`);
  const now = Date.now();

  for (const fixture of DEMO_FIXTURES) {
    const home = bySlug.get(fixture.homeSlug);
    const away = bySlug.get(fixture.awaySlug);
    if (!home || !away) {
      console.warn(`  ! Takım bulunamadı: ${fixture.homeSlug} / ${fixture.awaySlug}`);
      continue;
    }

    const [match] = await db
      .insert(matches)
      .values({
        league: home.league,
        week: fixture.week,
        homeTeamId: home.id,
        awayTeamId: away.id,
        kickoff: new Date(now + fixture.offsetHours * 60 * 60 * 1000),
        venue: fixture.venue,
        status: fixture.status,
        homeScore: fixture.homeScore,
        awayScore: fixture.awayScore,
      })
      .returning();

    if (!match) continue;

    const prediction = predictMatch(home, away);

    await db.insert(predictions).values({
      matchId: match.id,
      modelVersion: MODEL_VERSION,
      homeWin: prediction.homeWin,
      draw: prediction.draw,
      awayWin: prediction.awayWin,
      expectedHomeGoals: prediction.xgHome,
      expectedAwayGoals: prediction.xgAway,
      over25: prediction.over25,
      btts: prediction.btts,
      confidence: prediction.confidence,
      insight: prediction.insight,
    });
  }

  const teamCount = await db.select({ id: teams.id }).from(teams);
  const matchCount = await db.select({ id: matches.id }).from(matches);
  const predictionCount = await db.select({ id: predictions.id }).from(predictions);

  console.log("✓ Seed tamamlandı");
  console.log(`  takım: ${teamCount.length} · maç: ${matchCount.length} · tahmin: ${predictionCount.length}`);

  await closeDb();
}

main().catch(async (error) => {
  console.error("✗ Seed hatası:", error);
  await closeDb();
  process.exit(1);
});
