"use client";

import { useEffect } from "react";

/**
 * Sunucunun uyanık kalmasına yardım eder: sekme görünürken 3 dakikada bir
 * hafif /api/health isteği atılır. Render ücretsiz planı boşta uykuya geçtiği
 * için ilk tıklama 15-20 sn bekliyordu; bu istek o beklemeyi ortadan kaldırır.
 */
export function KeepWarm() {
  useEffect(() => {
    let timer: number | undefined;

    const ping = () => {
      if (document.visibilityState !== "visible") return;
      fetch("/api/health", { cache: "no-store" }).catch(() => {});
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
