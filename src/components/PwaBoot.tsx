"use client";

import { useEffect } from "react";

/**
 * Service worker'ı ilk açılışta sessizce kaydeder. Amaç: Render ücretsiz planı
 * uyuduğunda (ilk açılış 20-35 sn) son görünen sayfanın önbellekten anında
 * açılması — bkz. public/sw.js.
 */
export function PwaBoot() {
  useEffect(() => {
    if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
    const register = () => {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => undefined);
    };
    if (document.readyState === "complete") register();
    else window.addEventListener("load", register, { once: true });
  }, []);

  return null;
}
