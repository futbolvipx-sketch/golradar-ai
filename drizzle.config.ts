import { defineConfig } from "drizzle-kit";

/**
 * DATABASE_URL yoksa yerel geliştirme varsayılanı (runbook ile aynı) kullanılır.
 * drizzle-kit komutları yalnızca yerel/uzak bir PostgreSQL'e bağlanabildiğinde çalışır.
 */
const connectionString =
  process.env.DATABASE_URL ??
  "postgresql://postgres:postgres@127.0.0.1:5432/app_db";

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: {
    url: connectionString,
  },
  strict: true,
  verbose: true,
});
