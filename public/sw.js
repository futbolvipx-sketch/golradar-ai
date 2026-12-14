/* PolatTips service worker — PWA kurulumu ve web push.
   Sayfa/API yanıtları ÖNBELLEKLENMEZ (oranlar bayatlamasın); yalnız
   çevrimdışıyken basit bir bilgi sayfası gösterilir. */

const VERSION = "polattips-sw-v1";

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(caches.open(VERSION).then((cache) => cache.addAll(["/icons/icon-192.png"])));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key)));
      await self.clients.claim();
    })(),
  );
});

const OFFLINE_HTML = `<!doctype html><html lang="tr"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Bağlantı yok · PolatTips</title>
<style>html{background:#050807;color:#e8f6ee;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
display:grid;place-items:center;min-height:100vh;margin:0;text-align:center;padding:24px}
.b{max-width:320px}.d{width:10px;height:10px;border-radius:50%;background:#33dd79;margin:0 auto 18px}
h1{font-size:19px;margin:0 0 8px}p{color:#7f9c8b;font-size:14px;line-height:1.5;margin:0}
a{display:inline-block;margin-top:20px;color:#33dd79;text-decoration:none;border:1px solid #1d3a29;
border-radius:12px;padding:11px 18px;font-size:14px}</style></head>
<body><div class="b"><div class="d"></div><h1>İnternet bağlantısı yok</h1>
<p>Kuponlar ve canlı istatistikler için bağlantı gerekiyor. Bağlandığında sayfayı yenile.</p>
<a href="/">Yeniden dene</a></div></body></html>`;

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  if (request.mode !== "navigate") return;
  event.respondWith(
    fetch(request).catch(
      () => new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } }),
    ),
  );
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch (error) {
    payload = { title: "PolatTips", body: event.data ? event.data.text() : "" };
  }
  const title = payload.title || "PolatTips";
  const options = {
    body: payload.body || "",
    tag: payload.tag || "polattips",
    icon: "/icons/icon-192.png",
    badge: "/icons/favicon-64.png",
    lang: "tr",
    data: { url: payload.url || "/" },
    renotify: false,
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if ("focus" in client) {
          await client.focus();
          if ("navigate" in client) await client.navigate(target);
          return;
        }
      }
      if (self.clients.openWindow) await self.clients.openWindow(target);
    })(),
  );
});
