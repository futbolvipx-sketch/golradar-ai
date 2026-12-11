# DEPLOY — GitHub → Render

Bu dosya, runbook'taki adımları **bu depoya göre düzeltilmiş** hâliyle içerir.
Her komut kopyala-çalıştır hazırdır; `KULLANICI` yerine kendi GitHub kullanıcı adınızı yazın.

---

## 0) Önkoşullar

| Gereksinim | Kontrol | Not |
| --- | --- | --- |
| Node 22 (min 20.9) | `node -v` | Depoda `.nvmrc` = 22 |
| Git | `git --version` | |
| PostgreSQL (yerel) | `psql --version` | `db:push` ve `db:seed` için **çalışan sunucu** gerekir |
| GitHub deposu | — | Boş repo açın: `golradar-ai` (README/`.gitignore` eklemeden) |
| Render hesabı | — | Blueprint için GitHub erişim izni istenir |

> ⚠️ Yaygın hata: sadece `psql` istemcisi kurulu olması yetmez. `drizzle-kit push`
> `DATABASE_URL`'e **TCP ile bağlanır**. DB yoksa `psql: could not connect` benzeri hata alırsınız
> — bu durumda uygulama yine çalışır (demo veri), ama şema yayını yapılmaz.

---

## 1) Yerel kurulum + şema + seed

```bash
npm install

# PostgreSQL'e veritabanı oluştur (yoksa)
createdb app_db 2>/dev/null || psql -U postgres -c "CREATE DATABASE app_db;"

export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"

npx drizzle-kit push --force     # şemayı uygula (9 tablo/indeks ifadesi)
npm run db:seed                  # 10 takım + 10 maç + 10 tahmin
```

Runbook'taki `npx drizzle-kit push --force` **doğrudur**; `--force` onay sormadan uygular.
Alternatif (migration tabanlı, üretimde önerilir):

```bash
npm run db:generate   # drizzle/ altına SQL üretir (depoda mevcut)
npx drizzle-kit migrate
```

## 2) Zorunlu doğrulama — üçü de hatasız geçmeli

```bash
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
```

Beklenen çıktı: typegen `✓ Route types generated successfully`, tsc **hiç satır yazmadan**
çıkar (exit 0), build `✓ Compiled successfully` + route tablosu.

`npm exec tsc -- --noEmit --pretty false` runbook'ta doğru yazılmış; kısayolu `npm run typecheck`.

## 3) GitHub

```bash
git init
git add .
git commit -m "GOL RADAR AI v1"
git branch -M main
git remote add origin https://github.com/KULLANICI/golradar-ai.git
git push -u origin main
```

- `.env`, `.env.local` **gitignore'da** — sır commit edilmez, sadece `.env.example` gider.
- `node_modules/` ve `.next/` de gitignore'da; Render bağımlılıkları kendi kurar.
- Kimlik doğrulama: HTTPS + Personal Access Token (şifre ile push çalışmaz) veya SSH.
  PAT kullanacaksanız: `git remote set-url origin https://<TOKEN>@github.com/KULLANICI/golradar-ai.git`
  (token'ı commit geçmişine yazmayın).

## 4) Render — Blueprint

Dashboard > **New +** > **Blueprint** > depoyu seç > **Deploy**.

`render.yaml` şunları kurar:

| Kaynak | Ayar |
| --- | --- |
| `golradar-db` | PostgreSQL 17, `app_db`, free plan, frankfurt |
| `golradar-ai` | Node web servisi, `npm ci --include=dev && npm run build`, `npm run start`, health check `/api/health`, `DATABASE_URL` DB'den enjekte |

**Blueprint dosyasını yayına almadan doğrulama (isteğe bağlı ama önerilir):**

```bash
# Render CLI v2.7.0+ gerekir
render login                      # veya: export RENDER_API_KEY=...
render blueprints validate render.yaml
```

Bu komut dosya geçersizse **sıfırdan farklı** çıkış kodu verir. CLI kurulu değilse hızlı
alternatif — resmî JSON şemasına karşı kontrol:

```bash
curl -s https://render.com/schema/render.yaml.json -o /tmp/render-schema.json
python3 - <<'PY'
import json, yaml
from jsonschema import Draft202012Validator
schema = json.load(open('/tmp/render-schema.json'))
doc = yaml.safe_load(open('render.yaml'))
errs = list(Draft202012Validator(schema).iter_errors(doc))
print("✓ geçerli" if not errs else [e.message for e in errs])
PY
```

## 5) İlk deploy sonrası: Render DB'sine şema + seed

Ücretsiz planda **Shell ve preDeployCommand yok**, bu yüzden şemayı kendi makinenizden
Render DB'sine uygularsınız (tek seferlik):

1. Render > `golradar-db` > **Connections** > **External Database URL** kopyalayın.
2. Yerelde:

```bash
export DATABASE_URL="postgresql://golradar:...@dpg-xxxx-a.frankfurt-postgres.render.com/app_db?sslmode=require"
npx drizzle-kit push --force
npm run db:seed
```

3. Kontrol:

```bash
curl -s https://golradar-ai.onrender.com/api/health     # "mode": "database" olmalı
curl -s https://golradar-ai.onrender.com/api/matches | head -c 300
```

Bu adımı atlarsanız uygulama **demo veri** ile çalışır (rozet: `demo veri`) — kırılmaz,
sadece DB boş kalır.

> Alternatif (kalıcı çözüm): Starter plana geçip `render.yaml`'a
> `preDeployCommand: npx drizzle-kit migrate` ekleyin → her deploy'da migration otomatik uygulanır.

## 6) Free plan gerçekleri

- Web servisi 15 dk trafik almazsa uyur; ilk istek 30-60 sn sürebilir.
- **Ücretsiz PostgreSQL 30 gün sonra silinir** (Render kuralı). Kalıcı veri için plan yükseltin.
- Build dakikaları aylık kotaya sayılır.

## 7) Sorun giderme

| Belirti | Neden / Çözüm |
| --- | --- |
| Build: `drizzle-kit: not found` | `NODE_ENV=production` altında devDependencies kurulmaz → `buildCommand`'da `npm ci --include=dev` kullanın (bu depoda öyle). |
| Build: `next: not found` | `npm ci` çalışmamış; lockfile commit'li mi kontrol edin (`package-lock.json`). |
| `self-signed certificate` / `no pg_hba.conf entry` | Dış URL'de `?sslmode=require` gerekir. `src/db/client.ts` iç/dış URL'e göre SSL'i ayarlar; yerelde `DATABASE_URL`'e `sslmode=require` eklemeyin. |
| `connect ECONNREFUSED 127.0.0.1:5432` | Yerel PostgreSQL kapalı ya da `DATABASE_URL` yanlış. `pg_isready` ile kontrol edin. |
| Health check başarısız | Servis `0.0.0.0` ve `PORT` dinlemeli; `npm start` Next'in `PORT` desteğiyle çalışır. `next start -p 3001` gibi sabit port **kullanmayın**. |
| Sayfalar 500 veriyor | `render logs` / Dashboard > Logs. DB erişimi düşse bile `data.ts` demo veriye düşer; 500 görüyorsanız hata büyük olasılıkla env değişkeni (`DATABASE_URL` biçimi) kaynaklıdır. |
| Türkçe karakter bozuk | Tüm dosyalar UTF-8; DB'de `client_encoding` UTF8 (Render varsayılanı). |

## 8) Bu ortamda ne doğrulandı, ne doğrulanmadı

| Durum | Sonuç |
| --- | --- |
| `npx next typegen` | ✅ geçti |
| `tsc --noEmit --pretty false` | ✅ 0 hata |
| `npm run build` | ✅ 6 route derlendi |
| Sayfalar (SSR) + API | ✅ 200, gerçek tarayıcıda görsel kontrol yapıldı (masaüstü + 420 px mobil) |
| Şema SQL'i | ✅ PGlite (WASM Postgres) üzerinde uygulandı: 3 tablo, 6 indeks; 10 takım + 10 maç + 10 tahmin yazılıp geri okundu |
| `drizzle-kit push` (gerçek sunucu) | ⚠️ bu ortamda PostgreSQL **sunucusu** yok, sizin makinenizde çalıştırılmalı |
| `render blueprints validate` | ⚠️ Render kimliği gerektiği için çalıştırılamadı; `render.yaml` resmî JSON şemasına karşı ✅ doğrulandı |
| GitHub push / Render deploy | ⚠️ kimlik bilgisi olmadan yapılamaz — adımlar yukarıda hazır |
