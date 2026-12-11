import { drizzle, type PostgresJsDatabase } from "drizzle-orm/postgres-js";
import postgres from "postgres";

import * as schema from "./schema";

export type Database = PostgresJsDatabase<typeof schema>;

let client: ReturnType<typeof postgres> | null = null;
let database: Database | null = null;

export function hasDatabase(): boolean {
  return Boolean(process.env.DATABASE_URL);
}

/**
 * Tembel (lazy) bağlantı: modül import edildiğinde DB'ye dokunulmaz.
 * Böylece `next build` sırasında DATABASE_URL olmasa da build kırılmaz.
 */
export function getDb(): Database {
  if (database) return database;

  const connectionString = process.env.DATABASE_URL;

  if (!connectionString) {
    throw new Error("DATABASE_URL tanımlı değil");
  }

  client = postgres(connectionString, {
    max: 5,
    idle_timeout: 20,
    connect_timeout: 10,
    // Render iç bağlantısı SSL istemez; dış bağlantı (public URL) ister.
    ssl: /localhost|127\.0\.0\.1|dpg-.*-a\.oregon-postgres/.test(connectionString)
      ? false
      : "require",
    // Bozuk bağlantı tüm isteği kilitlemesin, demo verisine düşebilelim.
    onnotice: () => {},
  });

  database = drizzle(client, { schema });
  return database;
}

export async function closeDb(): Promise<void> {
  if (client) {
    await client.end({ timeout: 5 });
    client = null;
    database = null;
  }
}

export { schema };
