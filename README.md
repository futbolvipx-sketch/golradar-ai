# GOL RADAR AI

Poisson dağılımı + Dixon-Coles düzeltmesi kullanan, **veritabanı destekli futbol maç tahmin
motoru** ve radar paneli. Next.js 15 (App Router) · TypeScript · Drizzle ORM · PostgreSQL ·
Render Blueprint.

> ⚠️ Bu bir olasılık motorudur. Çıktılar garanti değildir, bahis tavsiyesi değildir.
> Depodaki takım katsayıları **demo verisidir**; gerçek veriyle değiştirilmelidir.

---

## Ne yapar?

| Ekran | İçerik |
| --- | --- |
| `/` panel | Lig nabzı (maç sayısı, ortalama xG, ortalama güven), radar spotlight, maç kartları (1X2, xG, en olası skor, 2.5 üst, KG, güven), motor açıklaması |
| `/mac/[slug]` | Takım karşılaştırmalı radar grafiği, tam 1X2, piyasalar (2.5/1.5/3.5 üst, KG), 6×6 skor ızgarası, model yorumu |
| `/api/matches` | Tüm maçlar + tahminler (JSON) |
| `/api/predict/[slug]` | Tek maç tahmini (JSON) |
| `/api/health` | Render health check + DB durumu |

**Motor:** `xG_ev = (lig_ort/2) × hücum_ev × savunma_dep × ev_avantajı`, aynı formül deplasman
için simetrik. Ardından 9×9 Poisson matrisi kurulur, `(0-0, 1-0, 0-1, 1-1)` hücreleri
Dixon-Coles ρ düzeltmesiyle yeniden ağırlıklandırılır, matris toplanarak 1X2 / üst-alt / KG
olasılıkları ve güven skoru üretilir. Tüm fonksiyonlar saf (deterministik) — `src/lib/model.ts`.

## Dosya yapısı

```
src/
  app/
    page.tsx                 # panel
    mac/[slug]/page.tsx      # maç detayı
    api/{matches,predict,health}
    globals.css              # tüm stil (harici font/CDN yok)
    icon.svg                 # favicon
  components/                # Header, RadarChart (SVG), ProbBar, MatchCard
  db/
    schema.ts                # teams / matches / predictions + unique index'ler
    client.ts                # tembel (lazy) postgres-js bağlantısı
  lib/
    model.ts                 # tahmin motoru (saf fonksiyonlar)
    data.ts                  # DB → yoksa demo veri seti
    demo-data.ts             # 10 takım, 10 maç (seed ile aynı kaynak)
    format.ts, types.ts
scripts/seed.ts              # demo verisini PostgreSQL'e yazar
drizzle/                     # üretilmiş SQL migration
render.yaml                  # Render Blueprint (web servis + Postgres)
DEPLOY.md                    # GitHub + Render adım adım
```

## Kurulum

```bash
# Node 22 önerilir (.nvmrc), Node >= 20.9 çalışır
npm install

# PostgreSQL (yerel) hazırla
export DATABASE_URL="postgresql://postgres:postgres@127.0.0.1:5432/app_db"
createdb app_db 2>/dev/null || true      # DB yoksa

npm run db:push        # şemayı uygula (drizzle-kit push --force)
npm run db:seed        # demo takım/maç/tahmin verisini yaz
npm run dev            # http://localhost:3000
```

**DB olmadan da çalışır:** `DATABASE_URL` tanımlı değilse (veya DB'ye ulaşılamazsa) uygulama
gömülü demo veri setiyle açılır ve header'da `demo veri` rozeti görünür. Bu sayede
`next build` hiçbir zaman veritabanına bağımlı değildir.

## Komutlar

| Komut | Açıklama |
| --- | --- |
| `npm run dev` | Geliştirme sunucusu |
| `npm run build` / `npm start` | Üretim derlemesi / sunucu (Render `PORT`'u otomatik kullanır) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run db:generate` | Şema değişikliğinden SQL migration üret (`drizzle/`) |
| `npm run db:push` | Şemayı doğrudan DB'ye uygula (migration dosyası üretmez) |
| `npm run db:seed` | Demo veriyi yaz (idempotent: önce TRUNCATE) |
| `npm run db:studio` | Drizzle Studio |

## Zorunlu doğrulama (üçü de geçmeli)

```bash
npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build
```

Bu depo son hâliyle üçünden de **hatasız** geçer (Node 20.20 ve 22 üzerinde doğrulandı).

## API örneği

```bash
curl -s localhost:3000/api/matches | head -c 400
curl -s localhost:3000/api/predict/galatasaray-fenerbahce-h14
curl -s localhost:3000/api/health
```

`slug` biçimi: `{ev}-{deplasman}-h{hafta}`.

## Üretim notları

- **Bağlantı havuzu:** `src/db/client.ts` içinde `max: 5`, `connect_timeout: 10`. Render
  iç (internal) URL'de SSL kapalı, dış URL'de `require`.
- **Render health check:** `/api/health` her zaman 200 döner; `mode` alanı `database` veya
  `demo` olur. DB düşse bile servis ayakta kalır.
- **Sayfalar dinamik:** `export const dynamic = "force-dynamic"` → fiyat/tarih bilgisi istek
  anında üretilir, build sırasında DB gerekmez.
- Gerçek veriye geçiş: `src/lib/demo-data.ts` yerine kendi veri kaynağınızı (API-Football,
  Football-Data vb.) `src/lib/data.ts` içindeki `listMatches()` fonksiyonuna bağlayın; motor
  girişi sadece `attack / defense / form / tempo / setPiece / discipline` katsayılarıdır.
