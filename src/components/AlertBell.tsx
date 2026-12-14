"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { NotificationItem } from "@/lib/coupons";
import {
  disablePush,
  enablePush,
  pushState as readPushState,
  registerServiceWorker,
  sendTestPush,
  type PushUiState,
} from "@/lib/push-client";

const STORAGE_ON = "polattips-notify-on";
const STORAGE_SEEN = "polattips-notify-seen";
const POLL_MS = 120_000;

function readSeen(): string[] {
  try {
    const raw = localStorage.getItem(STORAGE_SEEN);
    return raw ? (JSON.parse(raw) as string[]) : [];
  } catch {
    return [];
  }
}

function writeSeen(ids: string[]): void {
  try {
    localStorage.setItem(STORAGE_SEEN, JSON.stringify(ids.slice(-200)));
  } catch {
    /* yoksay */
  }
}

/**
 * Kupon bildirimleri: yeni kupon hazırlandığında, kupon başladığında ve
 * sonuçlandığında haber verir. Açıkken tarayıcı bildirimi de gönderir.
 */
export function AlertBell() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [support, setSupport] = useState(true);
  const [push, setPush] = useState<PushUiState>("off");
  const [pushBusy, setPushBusy] = useState(false);
  const seenRef = useRef<string[]>([]);

  const load = useCallback(async (notify: boolean) => {
    try {
      const response = await fetch("/api/notifications", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { items: NotificationItem[] };
      const list = data.items ?? [];
      setItems(list);

      if (!notify) return;
      const fresh = list.filter((item) => !seenRef.current.includes(item.id));
      if (fresh.length === 0) return;
      seenRef.current = [...seenRef.current, ...list.map((item) => item.id)].slice(-200);
      writeSeen(seenRef.current);

      const lead = fresh[0];
      if (!lead) return;
      setToast(`${lead.title}`);
      window.setTimeout(() => setToast(null), 12_000);
      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("PolatTips", { body: `${lead.title} · ${lead.body}`, tag: lead.id });
      }
    } catch {
      /* ağ hatası — sessiz */
    }
  }, []);

  useEffect(() => {
    void (async () => {
      await registerServiceWorker();
      setPush(await readPushState());
    })();
  }, []);

  useEffect(() => {
    setSupport(typeof Notification !== "undefined");
    seenRef.current = readSeen();
    const stored = localStorage.getItem(STORAGE_ON) === "1";
    setEnabled(stored);
    void load(false);
    if (!stored) return;
    const timer = window.setInterval(() => void load(true), POLL_MS);
    return () => window.clearInterval(timer);
  }, [load]);

  async function toggle() {
    const next = !enabled;
    setEnabled(next);
    try {
      localStorage.setItem(STORAGE_ON, next ? "1" : "0");
    } catch {
      /* yoksay */
    }

    if (next) {
      if (typeof Notification !== "undefined" && Notification.permission === "default") {
        try {
          await Notification.requestPermission();
        } catch {
          /* yoksay */
        }
      }
      await load(false);
      setToast("Bildirimler açık · yeni kupon, kupon başlangıcı ve sonuçlarda haber vereceğim");
      window.setTimeout(() => setToast(null), 8000);
    }
    setOpen(false);
  }

  async function togglePush() {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      const result = push === "on" ? await disablePush() : await enablePush();
      setPush(result.state);
      setToast(result.message);
      window.setTimeout(() => setToast(null), 9000);
    } finally {
      setPushBusy(false);
    }
  }

  async function testPush() {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      setToast(await sendTestPush());
      window.setTimeout(() => setToast(null), 9000);
    } finally {
      setPushBusy(false);
    }
  }

  const pushLabel =
    push === "on"
      ? "Açık · bu cihaz kayıtlı"
      : push === "blocked"
        ? "Tarayıcıda engellenmiş"
        : push === "unsupported"
          ? "Bu tarayıcı desteklemiyor"
          : push === "ios-hint"
            ? "iPhone: önce “Ana Ekrana Ekle”"
            : "Kapalı · uygulama kapalıyken de haber verir";

  const unseen = items.filter((item) => !seenRef.current.includes(item.id)).length;

  return (
    <div className="alert-wrap">
      <button
        type="button"
        className={`icon-btn ${enabled ? "is-on" : ""}`}
        onClick={() => {
          setOpen((value) => !value);
          seenRef.current = items.map((item) => item.id);
          writeSeen(seenRef.current);
        }}
        aria-label="Kupon bildirimleri"
        aria-expanded={open}
      >
        <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
          <path
            d="M18 8.5a6 6 0 10-12 0c0 5-2 6.5-2 6.5h16s-2-1.5-2-6.5z"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeLinejoin="round"
          />
          <path d="M10 19a2.2 2.2 0 004 0" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
        {unseen > 0 ? <span className="badge-count">{unseen}</span> : null}
      </button>

      {open ? (
        <div className="alert-panel">
          <div className="alert-head">
            <b>Kupon bildirimleri</b>
            <button type="button" className={`switch ${enabled ? "is-on" : ""}`} onClick={toggle}>
              {enabled ? "Açık" : "Kapalı"}
            </button>
          </div>
          <div className="push-row">
            <div className="push-copy">
              <b>Telefon bildirimi</b>
              <em>{pushLabel}</em>
            </div>
            <button
              type="button"
              className={`push-btn ${push === "on" ? "is-on" : ""}`}
              onClick={togglePush}
              disabled={pushBusy || push === "unsupported" || push === "ios-hint"}
            >
              {pushBusy ? "..." : push === "on" ? "Kapat" : "Aç"}
            </button>
          </div>
          {push === "on" ? (
            <button type="button" className="push-test" onClick={testPush} disabled={pushBusy}>
              Test bildirimi gönder
            </button>
          ) : null}
          <p className="alert-note">
            Yeni kupon hazırlandığında, kupon başladığında ve sonuçlandığında haber verir. Sayfa
            açıkken 2 dakikada bir kontrol eder; telefon bildirimi açıksa uygulama kapalıyken de
            gelir{support ? "" : " (bu tarayıcı sayfa içi bildirimi desteklemiyor)"}.
          </p>
          {items.length === 0 ? (
            <p className="alert-empty">Henüz bildirim yok.</p>
          ) : (
            <ul className="alert-list">
              {items.slice(0, 8).map((item) => (
                <li key={item.id}>
                  <span>
                    {item.title}
                    <em>{item.body}</em>
                  </span>
                  <b>{new Date(item.at).toLocaleTimeString("tr-TR", { hour: "2-digit", minute: "2-digit" })}</b>
                </li>
              ))}
            </ul>
          )}
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
