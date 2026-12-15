/* PolatTips service worker — PWA kurulumu, web push ve HIZLI AÇILIŞ.

   Neden: Render ücretsiz planında sunucu 15 dakika trafik olmayınca uyuyor ve
   ilk açılış 20-35 sn beyaz ekranla geçiyordu. Artık son başarılı sayfa
   önbellekte tutulur: ağ 4 sn içinde yanıt vermezse sayfa önbellekten ANINDA
   açılır, arkasından sunucu uyanınca "Yenile" düğmesi çıkar.

   API yanıtları (skor/oran) önbelleklenmez — onlar her zaman ağdan gelir. */

const VERSION = "polattips-sw-v2";
const PAGES = "polattips-pages-v2";
const NAV_TIMEOUT_MS = 4000;

self.addEventListener("install", (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(["/icons/icon-192.png"]))
      .catch(() => undefined),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key !== VERSION && key !== PAGES).map((key) => caches.delete(key)),
      );
      await self.clients.claim();
      // İlk açılışta bu sayfa SW denetiminde değildi; hızlı açılış için
      // ana sayfaları şimdi önbelleğe al.
      const pages = await caches.open(PAGES);
      await Promise.all(
        ["/", "/basar"].map((url) =>
          pages.add(new Request(url, { cache: "reload" })).catch(() => undefined),
        ),
      );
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

/* Önbellekten açılan sayfaya eklenen ince şerit: sunucu uyanınca "Yenile" çıkar. */
const WAKE_BAR = `<div id="pt-wake" style="position:fixed;left:0;right:0;bottom:0;z-index:9999;display:flex;
align-items:center;gap:9px;padding:10px 14px;font:600 12.5px system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;
background:#0a1510;color:#e8f6ee;border-top:1px solid #1d3a29;box-shadow:0 -8px 24px rgba(0,0,0,.45)">
<span style="width:8px;height:8px;border-radius:50%;background:#f5c451;flex:0 0 auto"></span>
<span id="pt-wake-txt" style="flex:1 1 auto">Sunucu uyanıyor · son görüntülenen veri</span>
<button id="pt-wake-btn" type="button" style="display:none;flex:0 0 auto;border:1px solid rgba(51,221,121,.55);
background:rgba(51,221,121,.16);color:#33dd79;border-radius:8px;padding:6px 12px;font:700 12px system-ui;cursor:pointer">
Yenile</button></div>
<script>(function(){var bar=document.getElementById('pt-wake');var btn=document.getElementById('pt-wake-btn');
var txt=document.getElementById('pt-wake-txt');if(!bar)return;
var tick=setInterval(function(){fetch('/api/health',{cache:'no-store'}).then(function(r){if(r.ok){
clearInterval(tick);txt.textContent='Sunucu hazır · taze veri için yenile';btn.style.display='inline-block';
document.getElementById('pt-wake').querySelector('span').style.background='#33dd79';}}).catch(function(){});},3000);
btn.addEventListener('click',function(){location.reload();});})();</script>`;

function withWakeBar(html) {
  if (html.indexOf('id="pt-wake"') !== -1) return html;
  if (html.indexOf("</body>") === -1) return html;
  return html.replace("</body>", WAKE_BAR + "</body>");
}

async function handleNavigation(request) {
  const cache = await caches.open(PAGES);
  const cached = await cache.match(request);
  const network = fetch(request).then((response) => {
    if (response && response.ok) cache.put(request, response.clone()).catch(() => undefined);
    return response;
  });

  if (!cached) {
    try {
      return await network;
    } catch {
      return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
    }
  }

  // Ağ önce denenir; 4 sn içinde gelmezse önbellekten anında açılır.
  const timeout = new Promise((resolve) => setTimeout(() => resolve(null), NAV_TIMEOUT_MS));
  const winner = await Promise.race([network.catch(() => null), timeout]);
  if (winner) return winner;

  try {
    const html = await cached.text();
    return new Response(withWakeBar(html), {
      headers: { "Content-Type": "text/html; charset=utf-8", "X-PT-Cache": "stale" },
    });
  } catch {
    return new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  // Sayfa açılışları dışında hiçbir şey önbelleklenmez (API/skor her zaman taze).
  if (request.mode !== "navigate") return;
  event.respondWith(handleNavigation(request));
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
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = (event.notification.data && event.notification.data.url) || "/";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (client.url.indexOf(url) !== -1 && "focus" in client) return client.focus();
      }
      return self.clients.openWindow(url);
    })(),
  );
});
