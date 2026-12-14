import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import webpush from "web-push";

import { dbConfigured, dbStatus, getDb } from "./db";

/* ==========================================================================
   WEB PUSH (telefon/bilgisayar bildirimi)
   VAPID anahtarları ortam değişkeninden okunur (repoya yazılmaz):
     VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT
   Abonelikler PostgreSQL varsa tabloda, yoksa .data/push.json dosyasında tutulur.
   ========================================================================== */

const DATA_DIR = join(process.cwd(), ".data");
const STORE_PATH = join(DATA_DIR, "push.json");

export interface PushSubscriptionRecord {
  endpoint: string;
  keys: { p256dh: string; auth: string };
  createdAt: string;
}

interface FileStore {
  subscriptions: PushSubscriptionRecord[];
}

export function vapidPublicKey(): string | null {
  const key = (process.env.VAPID_PUBLIC_KEY ?? "").trim();
  return key.length > 0 ? key : null;
}

export function vapidPrivateKey(): string | null {
  const key = (process.env.VAPID_PRIVATE_KEY ?? "").trim();
  return key.length > 0 ? key : null;
}

export function pushConfigured(): boolean {
  return vapidPublicKey() !== null && vapidPrivateKey() !== null;
}

let detailsSet = false;

function ensureDetails(): boolean {
  if (!pushConfigured()) return false;
  if (detailsSet) return true;
  try {
    webpush.setVapidDetails(
      (process.env.VAPID_SUBJECT ?? "mailto:futbolvipx@gmail.com").trim(),
      vapidPublicKey()!,
      vapidPrivateKey()!,
    );
    detailsSet = true;
    return true;
  } catch {
    return false;
  }
}

function readFileStore(): FileStore {
  try {
    if (!existsSync(STORE_PATH)) return { subscriptions: [] };
    const parsed = JSON.parse(readFileSync(STORE_PATH, "utf8")) as FileStore;
    return { subscriptions: Array.isArray(parsed.subscriptions) ? parsed.subscriptions : [] };
  } catch {
    return { subscriptions: [] };
  }
}

function writeFileStore(store: FileStore): void {
  try {
    if (!existsSync(DATA_DIR)) mkdirSync(DATA_DIR, { recursive: true });
    writeFileSync(STORE_PATH, JSON.stringify(store), "utf8");
  } catch {
    /* yoksay */
  }
}

/** Abonelikleri kaydet: önce PostgreSQL, olmazsa dosya. */
export async function saveSubscription(record: PushSubscriptionRecord): Promise<boolean> {
  const sql = await getDb();
  if (sql) {
    try {
      await sql`
        insert into gr_push_subs (endpoint, p256dh, auth)
        values (${record.endpoint}::text, ${record.keys.p256dh}::text, ${record.keys.auth}::text)
        on conflict (endpoint) do update set p256dh = excluded.p256dh, auth = excluded.auth, last_ok_at = now()
      `;
      return true;
    } catch {
      /* dosyaya düş */
    }
  }
  const store = readFileStore();
  const others = store.subscriptions.filter((item) => item.endpoint !== record.endpoint);
  others.push(record);
  writeFileStore({ subscriptions: others.slice(-2000) });
  return true;
}

export async function removeSubscription(endpoint: string): Promise<void> {
  const sql = await getDb();
  if (sql) {
    try {
      await sql`delete from gr_push_subs where endpoint = ${endpoint}::text`;
    } catch {
      /* yoksay */
    }
  }
  const store = readFileStore();
  writeFileStore({ subscriptions: store.subscriptions.filter((item) => item.endpoint !== endpoint) });
}

async function listSubscriptions(): Promise<PushSubscriptionRecord[]> {
  const sql = await getDb();
  if (sql) {
    try {
      const rows = await sql<{ endpoint: string; p256dh: string; auth: string; created_at: string }[]>`
        select endpoint, p256dh, auth, created_at from gr_push_subs order by created_at desc limit 5000
      `;
      return rows.map((row) => ({
        endpoint: row.endpoint,
        keys: { p256dh: row.p256dh, auth: row.auth },
        createdAt: String(row.created_at),
      }));
    } catch {
      /* dosyaya düş */
    }
  }
  return readFileStore().subscriptions;
}

export async function subscriptionCount(): Promise<number> {
  return (await listSubscriptions()).length;
}

export interface PushPayload {
  title: string;
  body: string;
  url?: string;
  tag?: string;
}

export interface PushResult {
  configured: boolean;
  subscribers: number;
  sent: number;
  removed: number;
  error: string | null;
}

/**
 * Tüm kayıtlı cihazlara bildirim gönderir.
 * 404/410 dönen (kaldırılmış) abonelikler silinir.
 */
export async function sendPushToAll(payload: PushPayload): Promise<PushResult> {
  const target = payload.url ?? "/";
  if (!ensureDetails()) {
    return { configured: false, subscribers: 0, sent: 0, removed: 0, error: "VAPID anahtarı yok" };
  }
  const subscriptions = await listSubscriptions();
  if (subscriptions.length === 0) {
    return { configured: true, subscribers: 0, sent: 0, removed: 0, error: null };
  }

  const body = JSON.stringify({
    title: payload.title,
    body: payload.body,
    url: target,
    tag: payload.tag ?? "polattips",
  });

  let sent = 0;
  let removed = 0;
  let lastError: string | null = null;

  await Promise.all(
    subscriptions.map(async (record) => {
      try {
        await webpush.sendNotification(
          { endpoint: record.endpoint, keys: record.keys },
          body,
          { TTL: 3600, urgency: "high" },
        );
        sent += 1;
      } catch (error) {
        const statusCode =
          typeof error === "object" && error !== null && "statusCode" in error
            ? Number((error as { statusCode?: number }).statusCode)
            : 0;
        if (statusCode === 404 || statusCode === 410) {
          removed += 1;
          await removeSubscription(record.endpoint);
        } else {
          lastError = error instanceof Error ? error.message : String(error);
        }
      }
    }),
  );

  return { configured: true, subscribers: subscriptions.length, sent, removed, error: lastError };
}

export interface PushStatus {
  configured: boolean;
  subscribers: number;
  storage: "postgres" | "file";
}

/** Arayüz ve teşhis için durum bilgisi */
export async function pushStatus(): Promise<PushStatus> {
  const db = dbConfigured() ? await dbStatus() : { configured: false, connected: false, error: null };
  return {
    configured: pushConfigured(),
    subscribers: await subscriptionCount(),
    storage: db.connected ? "postgres" : "file",
  };
}
