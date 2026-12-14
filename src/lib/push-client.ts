"use client";

/* ==========================================================================
   PWA + web push istemci tarafı
   · Service worker kaydı (uygulama ana ekrana eklenebilir)
   · Push aboneliği açma/kapama (uygulama kapalıyken de bildirim)
   ========================================================================== */

export type PushUiState = "unsupported" | "blocked" | "off" | "on" | "ios-hint";

function isIos(): boolean {
  if (typeof navigator === "undefined") return false;
  const ua = navigator.userAgent;
  const iosDevice = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && "ontouchend" in document);
  return iosDevice;
}

export function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const iosStandalone = (window.navigator as Navigator & { standalone?: boolean }).standalone === true;
  return window.matchMedia("(display-mode: standalone)").matches || iosStandalone;
}

export function pushSupport(): PushUiState {
  if (typeof window === "undefined") return "unsupported";
  if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
    return isIos() && !isStandalone() ? "ios-hint" : "unsupported";
  }
  return "off";
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;
  try {
    return await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  } catch {
    return null;
  }
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const buffer = new ArrayBuffer(raw.length);
  const output = new Uint8Array(buffer);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  const registration = await navigator.serviceWorker.getRegistration("/");
  if (!registration) return null;
  return registration.pushManager.getSubscription();
}

export async function pushState(): Promise<PushUiState> {
  const support = pushSupport();
  if (support === "unsupported" || support === "ios-hint") return support;
  if (typeof Notification !== "undefined" && Notification.permission === "denied") return "blocked";
  const subscription = await currentSubscription().catch(() => null);
  if (subscription && Notification.permission === "granted") return "on";
  return "off";
}

export interface EnablePushResult {
  ok: boolean;
  state: PushUiState;
  message: string;
}

/** İzin ister, abone olur ve aboneliği sunucuya yazar. */
export async function enablePush(): Promise<EnablePushResult> {
  const support = pushSupport();
  if (support === "unsupported") {
    return { ok: false, state: "unsupported", message: "Bu tarayıcı bildirimleri desteklemiyor." };
  }
  if (support === "ios-hint") {
    return {
      ok: false,
      state: "ios-hint",
      message: "iPhone'da bildirim için: Paylaş → “Ana Ekrana Ekle”, sonra uygulamayı oradan aç.",
    };
  }

  const registration = (await registerServiceWorker()) ?? (await navigator.serviceWorker.ready);
  if (!registration) {
    return { ok: false, state: "unsupported", message: "Service worker kurulamadı." };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return {
      ok: false,
      state: permission === "denied" ? "blocked" : "off",
      message: permission === "denied" ? "Bildirim izni reddedildi (tarayıcı ayarlarından açılabilir)." : "İzin verilmedi.",
    };
  }

  const keyResponse = await fetch("/api/push/key", { cache: "no-store" }).catch(() => null);
  const keyData = keyResponse && keyResponse.ok
    ? ((await keyResponse.json()) as { configured: boolean; publicKey: string | null })
    : null;
  if (!keyData?.configured || !keyData.publicKey) {
    return { ok: false, state: "off", message: "Sunucuda bildirim anahtarı tanımlı değil." };
  }

  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager
      .subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(keyData.publicKey),
      })
      .catch(() => null);
  }
  if (!subscription) {
    return { ok: false, state: "off", message: "Abonelik oluşturulamadı." };
  }

  const json = subscription.toJSON() as { endpoint?: string; keys?: { p256dh?: string; auth?: string } };
  const saved = await fetch("/api/push/subscribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint: json.endpoint, keys: json.keys }),
  })
    .then((response) => response.ok)
    .catch(() => false);

  return saved
    ? { ok: true, state: "on", message: "Telefon bildirimi açık — kupon hazır olunca haber vereceğim." }
    : { ok: false, state: "off", message: "Abonelik sunucuya kaydedilemedi." };
}

/** Aboneliği iptal eder ve sunucudan siler. */
export async function disablePush(): Promise<EnablePushResult> {
  const subscription = await currentSubscription().catch(() => null);
  if (!subscription) return { ok: true, state: "off", message: "Bildirim kapalı." };
  const endpoint = subscription.endpoint;
  await subscription.unsubscribe().catch(() => false);
  await fetch("/api/push/subscribe", {
    method: "DELETE",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ endpoint }),
  }).catch(() => undefined);
  return { ok: true, state: "off", message: "Telefon bildirimi kapatıldı." };
}

/** Test bildirimi ister (yalnız kayıtlı cihazlara gider). */
export async function sendTestPush(): Promise<string> {
  const response = await fetch("/api/push/test", { method: "POST" }).catch(() => null);
  if (!response || !response.ok) return "Test bildirimi gönderilemedi.";
  const data = (await response.json()) as { sent: number; subscribers: number; removed: number };
  if (data.sent > 0) return `Test bildirimi ${data.sent} cihaza gönderildi.`;
  if (data.subscribers === 0) return "Kayıtlı cihaz yok — önce bildirimi aç.";
  return "Bildirim gönderilemedi (abonelik geçersiz olabilir).";
}
