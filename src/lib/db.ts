import postgres from "postgres";

import type { Coupon } from "./coupon-types";

/* ==========================================================================
   Kalıcı depo (PostgreSQL).
   DATABASE_URL yoksa ya da bağlantı kurulamazsa uygulama dosya deposuyla
   (.data/coupons.json) çalışmaya devam eder — hiçbir özellik kırılmaz.
   ========================================================================== */

type Sql = ReturnType<typeof postgres>;

let client: Sql | null = null;
let initialising: Promise<Sql | null> | null = null;
let lastFailure = 0;
let lastError: string | null = null;

const RETRY_MS = 5 * 60 * 1000;

export interface DbStatus {
  configured: boolean;
  connected: boolean;
  error: string | null;
}

function connectionString(): string {
  return (process.env.DATABASE_URL ?? "").trim();
}

export function dbConfigured(): boolean {
  return connectionString().length > 0;
}

async function step(name: string, run: () => Promise<unknown>): Promise<void> {
  try {
    await run();
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    throw new Error(`${name}: ${message}`);
  }
}

async function bootstrap(sql: Sql): Promise<void> {
  await step("gr_coupons tablosu", () => sql`create table if not exists gr_coupons (
    id text primary key,
    date_key text not null,
    kind text not null,
    status text not null,
    result text not null,
    probability real not null,
    model_version text,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    payload jsonb not null
  )`);
  await step("gr_coupons indeksi", () => sql`create index if not exists gr_coupons_date_idx on gr_coupons (date_key)`);

  await step("gr_predictions tablosu", () => sql`create table if not exists gr_predictions (
    id bigserial primary key,
    coupon_id text not null,
    date_key text not null,
    kind text not null,
    model_version text,
    market text not null,
    match_id text not null,
    league_slug text not null,
    home text not null,
    away text not null,
    kickoff timestamptz not null,
    probability real not null,
    market_probability real,
    edge real,
    confidence integer not null,
    risk text not null,
    open_market_probability real,
    close_market_probability real,
    outcome text not null default 'pending',
    actual text,
    settled_at timestamptz,
    created_at timestamptz not null default now(),
    unique (coupon_id, match_id, market)
  )`);
  await step("gr_predictions tarih indeksi", () => sql`create index if not exists gr_predictions_date_idx on gr_predictions (date_key)`);
  await step("gr_predictions sonuç indeksi", () => sql`create index if not exists gr_predictions_outcome_idx on gr_predictions (outcome)`);

  await step("gr_app_migrations tablosu", () => sql`create table if not exists gr_app_migrations (
    migration_key text primary key,
    applied_at timestamptz not null default now()
  )`);

  // Karışık tahminler (günlük 4 ayrı maç, skordan notlanır)
  await step("gr_mixed_picks tablosu", () => sql`create table if not exists gr_mixed_picks (
    id text primary key,
    date_key text not null,
    market text not null,
    probability real not null,
    outcome text not null default 'pending',
    payload jsonb not null,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now()
  )`);
  await step("gr_mixed_picks tarih indeksi", () => sql`create index if not exists gr_mixed_picks_date_idx on gr_mixed_picks (date_key)`);

  // Web push abonelikleri (telefon bildirimi)
  await step("gr_push_subs tablosu", () => sql`create table if not exists gr_push_subs (
    endpoint text primary key,
    p256dh text not null,
    auth text not null,
    created_at timestamptz not null default now(),
    last_ok_at timestamptz
  )`);
}

function makeClient(url: string, ssl: boolean | "require", timeout: number): Sql {
  return postgres(url, {
    max: 3,
    idle_timeout: 20,
    connect_timeout: timeout,
    prepare: false,
    ssl,
    onnotice: () => undefined,
  });
}

async function connect(): Promise<Sql | null> {
  const url = connectionString();
  if (!url) return null;
  // Render iç (internal) bağlantılarda SSL istemez, dış bağlantılarda ister.
  // Önce SSL'siz deneriz; hata SSL kaynaklıysa bir kez de SSL ile deneriz.
  const attempts: Array<{ ssl: boolean | "require"; timeout: number }> = [
    { ssl: false, timeout: 8 },
    { ssl: "require", timeout: 12 },
  ];
  for (const attempt of attempts) {
    let client: Sql | null = null;
    try {
      client = makeClient(url, attempt.ssl, attempt.timeout);
      await client`select 1`;
      await bootstrap(client);
      lastError = null;
      return client;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      lastError = message;
      if (client) {
        try {
          await client.end({ timeout: 1 });
        } catch {
          /* yoksay */
        }
      }
      const sslRelated = /ssl|tls|certificate|encryption/i.test(message);
      if (attempt.ssl === false && sslRelated) continue; // SSL ile tekrar dene
      break;
    }
  }
  lastFailure = Date.now();
  console.warn(`[db] bağlanılamadı (${lastError}); dosya deposu kullanılacak`);
  return null;
}

/** Bağlantıyı (gerekirse yeniden) döndürür. */
export async function getDb(): Promise<Sql | null> {
  if (!dbConfigured()) return null;
  if (client) return client;
  if (initialising) return initialising;
  if (lastFailure && Date.now() - lastFailure < RETRY_MS) return null;
  initialising = connect().then((sql) => {
    client = sql;
    initialising = null;
    return sql;
  });
  return initialising;
}

export async function dbStatus(): Promise<DbStatus> {
  const sql = await getDb();
  return { configured: dbConfigured(), connected: Boolean(sql), error: lastError };
}

/** Verilen anahtarla bir kere çalışacak, işlem güvenli takip sıfırlaması. */
export async function resetTrackingOnce(migrationKey: string): Promise<boolean | null> {
  const sql = await getDb();
  if (!sql) return null;
  try {
    return await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext(${migrationKey}))`;
      const existing = await tx<{ migration_key: string }[]>`
        select migration_key from gr_app_migrations where migration_key = ${migrationKey} limit 1
      `;
      if (existing.length > 0) return false;
      await tx`delete from gr_predictions`;
      await tx`delete from gr_mixed_picks`;
      await tx`delete from gr_coupons`;
      await tx`insert into gr_app_migrations (migration_key) values (${migrationKey})`;
      return true;
    });
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    console.warn(`[db] takip sıfırlaması uygulanamadı: ${lastError}`);
    return null;
  }
}

/* ------------------------------- kuponlar -------------------------------- */

/** Kuponları (payload) veritabanına yazar/günceller. */
export async function persistCoupons(coupons: Coupon[]): Promise<number> {
  const sql = await getDb();
  if (!sql || coupons.length === 0) return 0;
  let written = 0;
  try {
    for (const coupon of coupons) {
      await sql`
        insert into gr_coupons (id, date_key, kind, status, result, probability, model_version, payload, updated_at)
        values (${coupon.id}, ${coupon.dateKey}, ${coupon.kind}, ${coupon.status}, ${coupon.result},
                ${coupon.probability}, ${coupon.modelVersion ?? null}, ${sql.json(coupon as never)}, now())
        on conflict (id) do update set
          status = excluded.status,
          result = excluded.result,
          probability = excluded.probability,
          model_version = excluded.model_version,
          payload = excluded.payload,
          updated_at = now()
      `;
      written += 1;
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    console.warn(`[db] kupon yazılamadı: ${lastError}`);
  }
  return written;
}

/**
 * jsonb kolonu bazı sürücü/ayar kombinasyonlarında string dönebiliyor.
 * Her iki durumu da güvenle nesneye çevirir.
 */
function parseJsonValue<T>(value: unknown): T | null {
  if (value === null || value === undefined) return null;
  if (typeof value === "string") {
    try {
      return JSON.parse(value) as T;
    } catch {
      return null;
    }
  }
  return value as T;
}

/** Veritabanındaki kuponları (en yeni gün önce) döndürür. */
export async function loadCoupons(limitDays = 45): Promise<Coupon[]> {
  const sql = await getDb();
  if (!sql) return [];
  try {
    const rows = await sql<{ payload: Coupon }[]>`
      select payload from gr_coupons
      where date_key >= to_char(now() - ${`${limitDays} days`}::interval, 'YYYYMMDD')
      order by date_key desc, created_at asc
    `;
    return rows
      .map((row) => parseJsonValue<Coupon>(row.payload))
      .filter((coupon): coupon is Coupon => Boolean(coupon && coupon.id && coupon.dateKey));
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    return [];
  }
}

/* ------------------------------ tahmin günlüğü --------------------------- */

/** Kupon oluşunca seçimleri tahmin günlüğüne yazar (idempotent). */
export async function logPredictions(coupon: Coupon): Promise<number> {
  const sql = await getDb();
  if (!sql) return 0;
  let written = 0;
  try {
    for (const selection of coupon.selections) {
      await sql`
        insert into gr_predictions (
          coupon_id, date_key, kind, model_version, market, match_id, league_slug, home, away, kickoff,
          probability, market_probability, edge, confidence, risk, open_market_probability
        ) values (
          ${coupon.id}, ${coupon.dateKey}, ${coupon.kind}, ${coupon.modelVersion ?? null},
          ${selection.type}, ${selection.matchId}, ${selection.leagueSlug}, ${selection.home}, ${selection.away},
          ${selection.kickoff}, ${selection.probability}, ${selection.marketProbability}, ${selection.edge},
          ${selection.confidence}, ${selection.risk}, ${selection.marketProbability}
        )
        on conflict (coupon_id, match_id, market) do nothing
      `;
      written += 1;
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    console.warn(`[db] tahmin yazılamadı: ${lastError}`);
  }
  return written;
}

/** Sonuç / kapanış oranı güncellemelerini işler (yalnız değişenler için). */
export async function syncPredictionResults(coupons: Coupon[]): Promise<number> {
  const sql = await getDb();
  if (!sql || coupons.length === 0) return 0;
  let updated = 0;
  try {
    for (const coupon of coupons) {
      for (const selection of coupon.selections) {
        const settledAt = selection.outcome === "pending" ? null : new Date().toISOString();
        const closeProbability = selection.closeProbability ?? null;
        const result = await sql`
          update gr_predictions set
            outcome = ${selection.outcome}::text,
            actual = ${selection.actual}::text,
            settled_at = case
              when ${selection.outcome}::text = 'pending' then null
              else coalesce(settled_at, ${settledAt}::timestamptz)
            end,
            close_market_probability = coalesce(${closeProbability}::real, close_market_probability)
          where coupon_id = ${coupon.id}
            and match_id = ${selection.matchId}
            and market = ${selection.type}
            and (outcome is distinct from ${selection.outcome}::text
                 or actual is distinct from ${selection.actual}::text
                 or (${closeProbability}::real is not null
                     and close_market_probability is distinct from ${closeProbability}::real))
          returning id
        `;
        updated += result.length;
      }
    }
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    console.warn(`[db] sonuç yazılamadı: ${lastError}`);
  }
  return updated;
}

/* --------------------------------- raporlar ------------------------------ */

export interface DbReport {
  totalPicks: number;
  settledPicks: number;
  /** Ortalama kapanış − açılış piyasa olasılığı (CLV, puan) */
  clvAverage: number | null;
  clvPositive: number;
  clvSample: number;
  firstDate: string | null;
}

/** CLV ve hacim özeti (yalnız piyasa verisi olan seçimler). */
export async function getDbReport(): Promise<DbReport | null> {
  const sql = await getDb();
  if (!sql) return null;
  try {
    const [row] = await sql<
      {
        total: string;
        settled: string;
        clv_avg: string | null;
        clv_pos: string;
        clv_n: string;
        first_date: string | null;
      }[]
    >`
      select
        count(*) as total,
        count(*) filter (where outcome in ('hit','miss')) as settled,
        avg(close_market_probability - open_market_probability) filter (
          where close_market_probability is not null and open_market_probability is not null
        ) as clv_avg,
        count(*) filter (
          where close_market_probability is not null and open_market_probability is not null
            and close_market_probability > open_market_probability
        ) as clv_pos,
        count(*) filter (
          where close_market_probability is not null and open_market_probability is not null
        ) as clv_n,
        min(date_key) as first_date
      from gr_predictions
    `;
    if (!row) return null;
    return {
      totalPicks: Number(row.total),
      settledPicks: Number(row.settled),
      clvAverage: row.clv_avg === null ? null : Number(row.clv_avg),
      clvPositive: Number(row.clv_pos),
      clvSample: Number(row.clv_n),
      firstDate: row.first_date,
    };
  } catch (error) {
    lastError = error instanceof Error ? error.message : String(error);
    return null;
  }
}
