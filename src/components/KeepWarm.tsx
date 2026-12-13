"use client";

import { useEffect } from "react";

/**
 * Sunucuyu uyanık tutar ve zamanlama görevini tetikler: sekme görünürken
 * 3 dakikada bir /api/cron/tick çağrılır (kupon üretimi, durum güncellemesi,
 * sonuç notlama). Render ücretsiz planı uyuduğu için ilk tıklama 15-20 sn
 * bekliyordu; bu istek o beklemeyi ortadan kaldırır.
 */
export function KeepWarm() {
  useEffect(() => {
    let timer: number | undefined;

    const ping = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/cron/tick", { cache: "no-store" }).catch(() => {});
    };

    const start = () => {
      window.clearInterval(timer);
      timer = window.setInterval(ping, 180_000);
    };

    ping();
    start();
    const onVisible = () => {
      if (document.visibilityState === "visible") {
        ping();
        start();
      }
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  return null;
}
