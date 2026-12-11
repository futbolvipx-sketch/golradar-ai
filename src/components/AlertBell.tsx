"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { AlertItem } from "@/lib/types";

const STORAGE_ON = "golradar-alerts-on";
const STORAGE_SEEN = "golradar-alerts-seen";
const POLL_MS = 60_000;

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
 * Gol sinyali bildirim düğmesi: %75 üzeri yeni bir sinyal düştüğünde
 * tarayıcı bildirimi gönderir, izin yoksa uygulama içi uyarı gösterir.
 */
export function AlertBell() {
  const [enabled, setEnabled] = useState(false);
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [toast, setToast] = useState<string | null>(null);
  const [support, setSupport] = useState(true);
  const seenRef = useRef<string[]>([]);

  const load = useCallback(async (notify: boolean) => {
    try {
      const response = await fetch("/api/alerts", { cache: "no-store" });
      if (!response.ok) return;
      const data = (await response.json()) as { alerts: AlertItem[] };
      setAlerts(data.alerts ?? []);

      if (!notify) return;
      const ids = (data.alerts ?? []).map((a) => a.id);
      const fresh = (data.alerts ?? []).filter((a) => !seenRef.current.includes(a.id));
      seenRef.current = [...seenRef.current, ...ids].slice(-200);
      writeSeen(seenRef.current);

      if (fresh.length === 0) return;
      const lead = fresh[0];
      if (!lead) return;
      const text = `${lead.home} - ${lead.away} · ${lead.label} %${Math.round(lead.probability * 100)}`;
      setToast(`Yeni gol sinyali: ${text}`);
      window.setTimeout(() => setToast(null), 12_000);

      if (typeof Notification !== "undefined" && Notification.permission === "granted") {
        new Notification("GOL RADAR AI · Gol sinyali", { body: text, tag: lead.id });
      }
    } catch {
      /* ağ hatası — sessiz */
    }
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
      // Açılışta mevcut sinyalleri "görüldü" say, sadece yenileri bildir
      await load(false);
      seenRef.current = alerts.map((a) => a.id);
      writeSeen(seenRef.current);
      setToast("Bildirimler açık · %75 üzeri yeni gol sinyallerinde haber vereceğim");
      window.setTimeout(() => setToast(null), 8_000);
    }
    setOpen(false);
  }

  const top = alerts[0];

  return (
    <div className="alert-wrap">
      <button
        type="button"
        className={`icon-btn ${enabled ? "is-on" : ""}`}
        onClick={() => setOpen((value) => !value)}
        aria-label="Gol sinyali bildirimleri"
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
        {alerts.length > 0 ? <span className="badge-count">{alerts.length}</span> : null}
      </button>

      {open ? (
        <div className="alert-panel">
          <div className="alert-head">
            <b>Gol sinyali bildirimi</b>
            <button type="button" className={`switch ${enabled ? "is-on" : ""}`} onClick={toggle}>
              {enabled ? "Açık" : "Kapalı"}
            </button>
          </div>
          <p className="alert-note">
            %75 ve üzeri gol sinyali düşen maçlar. Açıkken dakikada bir kontrol eder
            {support ? "" : " (bu tarayıcı bildirimi desteklemiyor)"}.
          </p>
          {alerts.length === 0 ? (
            <p className="alert-empty">Şu an %75 üzeri gol sinyali yok.</p>
          ) : (
            <ul className="alert-list">
              {alerts.slice(0, 6).map((alert) => (
                <li key={alert.id}>
                  <span>
                    {alert.home} - {alert.away}
                    <em>
                      {alert.league}
                      {alert.minute ? ` · ${alert.minute}'` : ""}
                    </em>
                  </span>
                  <b>
                    {alert.label} %{Math.round(alert.probability * 100)}
                  </b>
                </li>
              ))}
            </ul>
          )}
          {top ? <p className="alert-note">En güçlü: {top.home} - {top.away}</p> : null}
        </div>
      ) : null}

      {toast ? <div className="toast">{toast}</div> : null}
    </div>
  );
}
