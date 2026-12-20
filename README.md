# PolatTips

Mobil öncelikli futbol tahmin uygulaması. Maçları ESPN verisi ve olasılık modeliyle inceler; gerçekleşen sonuçları otomatik izler. Next.js 15 · TypeScript · Render.

> ⚠️ Yüzdeler model tahminidir; kesin sonuç garantisi veya bahis tavsiyesi değildir.

## Güncel kupon kuralları (izole iyileştirme dalı)

- Gol 2.5 üst, korner 7.5 üst, İY 0.5 üst ve karışık bölümün her birinde **4 farklı maç** hedeflenir.
- Yeni kuponlar arasında aynı maç tekrar kullanılmaz. Dört uygun ve ayrı maç bulunamazsa eşikler düşürülmez ve o kupon üretilmez.
- Karışık seçimler yalnız maç toplamı 2.5 üst veya ev/deplasman takım golü 1.5 üst pazarlarını kullanır; maç toplamı 1.5 üst ve KG Var kullanılmaz.
- Var olan ve sonuçlanmış geçmiş kayıtlar değiştirilmez. Bu değişiklik `feature/coupon-quality` dalındadır; canlıya henüz dağıtılmamıştır.
- Başarı oranı gerçek sonuçlardan hesaplanır ve örnek sayısıyla gösterilir. Kupon birleşik olasılığı seçim olasılıklarının çarpımına dayalı yaklaşık değerdir.

## Uygulama bölümleri

| Bölüm | İçerik |
| --- | --- |
| **Ana Sayfa** `/` | Üç ayrı kupon türü ve karışık tahminler; maç tekrarı önleme, veri zamanı ve canlı istatistikler |
| **Başarı** `/basar` | Kupon geçmişi, pazar bazlı sonuçlar, kalibrasyon ve örnek sayıları |

### Motor (`src/lib/model.ts`)
1. **Güç katsayıları:** ESPN puan durumundan takım başına `attack` / `defense` (lig ortalamasına
   göre, küçük örneklemlerde 1.0'a doğru küçültülmüş), gerçek `form` (W/D/L) ve sıra.
2. **xG:** `xG_ev = 1.34 × hücum_ev × savunma_dep × ev_avantajı`, deplasman simetrik.
3. **Poisson + Dixon-Coles:** 9×9 matris, düşük skor hücreleri ρ düzeltmesiyle yeniden ağırlıklandırılır.
4. **Canlı (in-play):** kalan dakikaya ölçeklenmiş Poisson ile güncel 1X2, üst hatları ve "sonraki gol".
5. **Sinyal & güven:** ayrışma (en güçlü − ikinci) + en olası skor ağırlığı → 25-94 arası güven;
   canlı maçlarda şut/isabet/korner yoğunluğu ile harmanlanır.

## Veri kaynağı
ESPN açık skor API'si (anahtar gerekmez):
`{host}/apis/site/v2/sports/soccer/{lig}/scoreboard|summary` ve `{host}/apis/v2/sports/soccer/{lig}/standings`.

**Host seçimi:** ESPN aynı API'yi iki hostta sunuyor. Bulut/datacenter IP'lerinden
(Fly, Render, AWS) `site.api.espn.com` **HTTP 403** dönerken `site.web.api.espn.com`
sorunsuz yanıt veriyor. Bu yüzden istemci önce `site.web.api`, olmazsa `site.api`
host'unu deniyor (`ESPN_HOSTS`). `/api/debug/espn?probe=1` hangi kaynağın erişilebilir
olduğunu raporlar.
**Kaynak artık dünya geneli:** `.../sports/soccer/all/scoreboard?dates=YYYYMMDD` tek istekle
günün **tüm** futbol maçlarını verir (tüm ülkeler, kadın ligleri, kupalar). Lig adı/ülke bilgisi
`leagues/dropdown` kataloğundan (24 saat cache) çözülür; saat dilimi sınırı için dün + bugün
çekilip **Istanbul gününe göre** süzülür. Puan durumu yalnızca o gün maçı olan en fazla 14 lig
için çekilir.

**Neden:** sadece 16 ligi tarayan eski sürüm, o liglerde maç olmadığında "canlı maç yok"
diyordu; artık Ligue 2, Keuken Kampioen, İskoçya Championship, Avusturya Bundesliga, kadın
ligleri ve kupalar dahil her canlı maç listede.

Önbellek: skorlar 120 sn, canlı özet 30 sn, puan durumu 6 saat (Next.js fetch cache).

## v3 · sinyaller, filtreler ve bildirim

- **Piyasa filtreleri (ana sayfa):** `/?m=guvenilir`, `/?m=1.5`, `/?m=2.5`, `/?m=korner` —
  her liste yüzdesi yüksekten aza sıralıdır (1. sıra = en yüksek yüzde).
- **Gol sinyali eşiği:** 1.5 / 2.5 / 3.5 üst hatlarından en güveniliri alınır;
  **%75 altındaki sinyaller gösterilmez** (`GOAL_SIGNAL_THRESHOLD`).
- **Kornerler yalnızca "üst":** 7.5–11.5 hatları Poisson ile hesaplanır, "en güvenilir korner"
  ~%78 olasılığa en yakın hattır. Alt korner önerisi üretilmez.
- **Öneri penceresi:** maç öncesi %62–90 (hedef ~%78), canlı %55–92; %97 üzeri gösterilmez
  (bilgi değeri yok). Bu yüzden öneriler ağırlıklı olarak 1.5 Üst / KG / favori taraf olur.
- **Maç detayında hızlı butonlar:** En Güvenilir · Korner Üst · 1.5 Üst · 2.5 Üst
  (ilgili panele atlar).
- **Başarı takibi (`/basar`):** her öneri maç sonunda gerçek skorla notlanır
  (MS 1/X/2, 1.5/2.5/3.5 üst, 2.5 alt, KG). İsabet oranı, kazanan/kaybeden/bekleyen sayıları.
  Kayıtlar süreç belleğinde tutulur; sunucu yeniden başlarsa gün içi kayıt sıfırlanır.
- **Bildirim düğmesi (üst çubuktaki zil):** açıldığında `/api/alerts` dakikada bir yoklanır;
  %75 üzeri yeni bir gol sinyali düştüğünde tarayıcı bildirimi (izin yoksa uygulama içi uyarı)
  gösterilir.
- **Sadeleştirme:** ana sayfa tek akışa indirildi (özet kart → filtre çipleri → gol sinyalleri →
  en yüksek yüzdeler → tüm maçlar), lig bazlı tekrar eden gruplar kaldırıldı.

## v5 · piyasa bazlı ayrı analiz

- **İki üst düzey buton:** `⚽ Gol Üstü · 1.5 / 2.5` ve `🚩 Korner Üstü · 7.5–10.5`.
  Sekmeler CSS `:has()` ile çalışır (JS gerekmez).
- **Gol listesi** `goalScore` ile sıralanır: 1.5 üst (%44), 2.5 üst (%26), model güveni (%18),
  sezon örneklemi (%7), DraftKings oranıyla uzlaşma (%5).
- **Korner listesi** `cornerScore` ile sıralanır: en iyi üst hat olasılığı (%46), beklenen korner
  hacmi (%26), gerçek takım korner verisi (%14), model güveni (%14).
- **Tekrar yok:** korner listesi ilk üçte gol listesindeki maçları kullanmaz
  (`cornerTopBoard(matches, 3, goalIds)`), sadece yeterli maç kalmazsa tekrar eder.
- **Bildirim paneli düzeltmesi:** üst çubuk `z-index: 60`, panel `z-index: 95` ve opak arka plan
  (`#0a1710`) — yazılar artık içeriğin arkasında kalmıyor; panel tipografisi büyütüldü.
- **Renk tazeleme:** gol vurgusu yeşil→lime, korner vurgusu cyan; kart üstlerinde ince ışık
  çizgisi, daha derin arka plan gradyanı, daha yüksek kontrast.

## v6 · sadeleştirme ve gün kuralı

- **Canlı gol sinyali kaldırıldı:** canlı kartlarda "Sonraki gol" ve canlı gol sinyali blokları
  yok; canlı ekran yalnızca skor, dakika, şut/isabet/korner ve kalan xG gösterir.
- **Gol önerisi yalnızca 1.5 / 2.5 üst** (`GOAL_REC_LINES`), 3.5 üst öneri olarak sunulmaz.
- **Yalnızca bugünün maçları:** ESPN `all` tahtası dün + bugün çekilir, ancak listeye sadece
  **İstanbul günü bugün olan** maçlar girer (gece yarısını geçenler dahil, dünkü/ileri tarihli
  maçlar hariç).
- **Her liste 3 maçla sınırlı:** gol üstü ve korner üstü sekmelerinde en fazla 3 kart.
- **Bildirim ucu** artık maç önü 1.5/2.5 üst önerilerini (%75+) döner.

## v7 · yalnızca maç önü

- **Canlı katman tamamen kaldırıldı:** `/canli` sayfası, canlı maçlar, canlı özet (şut/korner)
  istekleri ve canlı kart yok. Feed yalnızca `pre` + `post` maçları tutar (post sadece başarı
  takibi için).
- Arayüz iki piyasaya indirildi: **1.5 / 2.5 gol üstü** ve **korner üstü**, her biri en fazla
  **3 maç**.
- Alt menü: Ana Sayfa · Maç Önü · Başarı · Korner · Takip.
- Üst çubuktaki sayaç artık maç önü maç sayısını gösterir.

## v8 · PolatTips

- Uygulama adı **PolatTips**; sarı/kırmızı, göz yormayan palet (gündüz: krem, gece: sıcak koyu).
- **Gündüz/Gece düğmesi düzeltildi:** dosyada sonradan gelen `:root` bloğu açık tema değişkenlerini
  eziyordu; blok kaldırıldı, `color-scheme` ve `theme-color` temaya göre güncelleniyor.
- **1.5 üst ve 2.5 üst artık ayrı düğmeler**; her düğme kendi hattının en yüksek olasılıklı 3 maçını
  gösterir. Geçiş tamamen istemci tarafında (ağ isteği yok).
- **Hız:** feed 120 sn TTL + stale-while-revalidate (sayfa hiç veri beklemez), iskelet yükleme
  ekranı, `/api/health` keep-warm ping'i (Render uykusundan kaynaklı ilk tıklama gecikmesi).
- **Doğruluk:** gol olasılıkları DraftKings toplam gol beklentisiyle harmanlanır (model %68 /
  piyasa %32), form katsayısı modele girer, korner beklentisine maç başına şut hacmi eklenir, hat
  seçimi %80 olasılığa kalibre edilir. `/basar` sayfasında günün gerçek skorlarıyla model karnesi.
- Takip listesi (`/takip`, localStorage kayıtları) silindi.

## v9 · İlk yarı gol sayfası

- Yeni rota `/ilk-yari`: maç önü **ilk yarıda en az 1 gol** ihtimali, yüksekten aşağıya sıralı.
- Olasılık: harmanlanmış toplam gol beklentisi (λ) × **0.46** (gollerin ilk yarı payı) →
  `P = 1 - e^(-λ/2)`. Her maç için gerekçeler: xG dağılımı, form, 1.5/2.5 hatları, piyasa
  toplam çizgisi, lig sıralaması, maç başına şut.
- Ana sayfada kısayol kutusu, alt menüde **İY Gol** sekmesi.

## v10 · kilitli günlük bahisler

- Ana sayfada **dört ayrı düğme**: 1.5 üst (3 maç), 2.5 üst (2), korner üst (2), İY gol (3).
- Liste gün içinde **kilitlenir** (`.board-lock.json` + bellek): maç başlasa, bitse ya da fikstürden
  düşse de seçilen maçlar ve o günkü maç önü yüzdeleri değişmez. Maç bitince kartta "Bitti 2-1"
  etiketi çıkar.
- "Günün en iyileri" bloğu: her piyasanın en iyi seçimi tek bakışta.
- Sıralamalar kaliteye göre: hat olasılığı + gol güveni (1. sıra gerçekten en iyi).

## v16 · üç kupon (gol / korner / İY 0.5) + canlı istatistik

> Kupon başına 3 maç kuralı **v20** ile 2 maça indirildi (aşağıya bakın); diğer tüm kurallar geçerli.

- **Her türden tek kupon:** `Gol Kuponu` (2.5 üst gol), `Korner Kuponu` (8.5 üst korner),
  `İY 0.5 Üst Kuponu` (ilk yarıda en az 1 gol). Her biri **tam 3 maç**. Gün içinde ikinci kupon
  üretilmez; iki/üç kuponda aynı maç tekrar etmez.
- **Riskli maç kupona girmez:** olasılık eşiği 2.5 üst ve 8.5 kornerde %60, İY 0.5'te %70.
  Bu eşiğin altındaki maç "Yüksek risk" sayılır ve **kupona alınmaz**; 3 güvenli maç yoksa o kupon
  hiç oluşturulmaz (riskli maçla doldurulmaz).
- **Üstte üç buton:** 2.5 ÜST GOL · 8.5 ÜST KORNER · İY 0.5 ÜST. Butonlar anında (istemci tarafında,
  sayfa yenilenmeden) ilgili kuponu gösterir.
- **Canlı istatistik:** kupon maçı başladığında kartta **dakika, skor, şut, isabetli şut, korner,
  topla oynama, toplam gol ve ilk yarı golleri** görünür. Sunucu ilk boyamada veriyi hazırlar,
  istemci 20 saniyede bir `GET /api/live?m=lig:maç` ile tazeler (ESPN summary + keyEvents).
- **Otomatik notlama:** 2.5 üst gol gerçek skordan, 8.5 korner ESPN korner toplamından, İY 0.5 ise
  ilk yarı gol sayısından (keyEvents ≤45') hesaplanır. Ertelenen/iptal maç otomatik başarısız sayılmaz.
- **Başarı takibi:** `/basar` (günlük/haftalık/aylık yüzde, tür bazında isabet, kupon geçmişi).
- **Zamanlama:** `src/instrumentation.ts` (5 dk) + `GET /api/cron/tick`; veriler `.data/coupons.json`.
  Dış cron önerisi: `https://golradar-ai-koyc.onrender.com/api/cron/tick` (10 dk).
- **Veri kaynakları:** ESPN skorboard + canlı maç özeti + takım sezon istatistikleri + son 5 maç,
  DraftKings toplam gol oranları. Erişilemeyen kaynaklar (Sofascore/FotMob/Flashscore) kullanılmıyor.
- **Not:** Kuponlar günün **kalan** maç havuzundan kurulur. Gün sonuna doğru havuz daraldığı için
  (ve ücretsiz sunucu yeniden başlarsa) 3 güvenli maç bulunamazsa o kupon o gün oluşmaz — kural gereği.

## v17 · değer filtresi (edge), kalıcı kayıt ve model karnesi

- **Piyasa karşılaştırması:** Her seçimde `marketProbability` (DraftKings toplam oranından çıkarılan
  piyasa olasılığı) ve `edge = model − piyasa` tutulur. Oran yoksa **uydurulmaz**, alan `null` kalır
  (8.5 kornerde piyasa verisi yok). Arayüzde kart üzerinde `değer +7.1 pt` / `piyasa oranı yok` etiketi.
- **Dönüşüm:** DraftKings toplam çizgisi (çoğu zaman 3.5) bizim 2.5 / İY 0.5 çizgimize Poisson ile
  çevrilir (`src/lib/market.ts`). İY olasılığı ilk yarı gol payı (kalibrasyon ≈ 0.46) ile hesaplanır.
- **Değer tercihi:** Adaylar arasında en az 3 tanesi `edge ≥ +5 puan` ise kupon **yalnız onlardan**
  kurulur; değilse kupon ölmez, tüm güvenli adaylar arasından (değer ağırlıklı sıralama ile) seçilir.
  Not: eşik, henüz sonuçlanmış veriyle doğrulanmadığı için **sert eleme değil tercih** olarak çalışıyor.
- **PostgreSQL kalıcılığı:** `DATABASE_URL` varsa kuponlar ve tahmin günlüğü (`predictions`) tabloları
  otomatik oluşturulur, sunucu açılışında `hydrateStoreFromDb()` ile geri yüklenir. Ücretsiz Render
  yeniden başlamasında kuponlar artık **silinmez**. Bağlantı yoksa uygulama dosya deposuyla çalışmaya
  devam eder (`/basar` bunu açıkça yazar).
- **Tahmin günlüğü + CLV:** Her seçim için olasılık, açılış piyasa olasılığı ve maç başlamadan ~45 dk
  önce yakalanan **kapanış olasılığı** saklanır. `/basar` → *Kapanış çizgisi (CLV)*: ortalama CLV ve
  kapanışı yendiğimiz seçim sayısı.
- **Model karnesi (`/basar`):** Brier skoru, olasılık dilimlerine göre kalibrasyon tablosu
  (%50-59 … %90+; "dediği" vs "gerçekleşen"), değer grubu bazında isabet ve bahis türü bazında oran.
  Sonuçlanmış seçim yokken tüm hücreler `—` gösterilir; **hiçbir sayı uydurulmaz.**
- **Şema:** `gr_coupons(id, date_key, kind, status, result, probability, model_version, payload jsonb, updated_at)`,
  `gr_predictions(coupon_id, match_id, market, probability, open/close_market_probability, edge, outcome, …)`;
  `unique(coupon_id, match_id, market)` — tablolar `gr_` önekiyle ayrı tutulur, eski/başka şemalarla çakışmaz sayesinde yazma idempotent, sonuçlar `syncPredictionResults()` ile
  güncellenir.

### Veritabanını açmak (opsiyonel ama önerilir)

1. Ücretsiz bir Postgres açın (Neon / Supabase / Render Postgres — `render.yaml` içinde `golradar-db` tanımlı).
2. Ortam değişkeni olarak `DATABASE_URL` verin (`postgres://…`).
3. Başka adım yok: tablolar ilk istekte `CREATE TABLE IF NOT EXISTS` ile kurulur, veri otomatik akmaya başlar.

## v18 · takım bazlı ilk yarı verisi, ev/deplasman korner, lig ağırlığı

- **Takım bazlı ilk yarı verisi (İY 0.5):** ESPN skorboard'u ilk yarı gollerini vermiyor; bu bilgi
  yalnız maç özetinde (`keyEvents`, ≤45') var. `src/lib/team-splits.ts` her takımın **son 4 maçının**
  özetini çekip ilk yarıda attığı/yediği golleri sayar. Model λ'sı bu gerçek veriyle harmanlanır:
  `w = min(0.45, örneklem/8)` — 2 maçta %25, 4 maçta %45 ağırlık. Sahaya özel (ev/deplasman)
  örneklem 2 maçın altındaysa takımın tüm maçları kullanılır.
- **Ev/deplasman korner ayrımı:** Aynı modül `wonCorners` alanından takımın **evinde** ve
  **deplasmanında** kazandığı/verdiği korner ortalamalarını çıkarır. Beklenen korner üç kaynağın
  harmanıdır: (1) sezon istatistiği, (2) ev/deplasman ortalaması (`w = n/(n+6)`, en fazla %50),
  (3) son örneklenen maçların **gerçek** korner ortalamasına %30 çekme (aşırı uçları dizginler).
- **Lig ağırlığı:** `src/lib/league-weight.ts` — 5 büyük lig 1.00, diğer 1. ligler 0.96, kupa 0.95,
  2. ligler 0.90, diğerleri 0.82. **Hazırlık/dostluk maçları ağırlık 0 → kupona hiç alınmaz.**
  Ağırlık yalnız sıralamayı ve ön elemeyi etkiler; **olasılıklar değiştirilmez**.
- **Ölçüm maliyeti:** Korner ve İY kuponlarında en fazla 12 maç × (2 takım × 4 maç) özet isteği;
  hepsi 6 saat önbelleklenir (`fetch` revalidate 21600) ve süreç içi `Map` ile tekrar kullanılır.
- **Dürüstlük:** Örneklem yetmezse takım verisi hiç kullanılmaz ve model kendi tabanına düşer;
  her seçimin analiz metni kaç maçlık veri kullanıldığını ve ağırlığı yazar
  (örn. *"4 maç: ev sahibi maç başına 6.3, deplasman 4.3 korner → beklenen 13.1 (son 24 maçın
  ortalaması 11.7 ile 12.7); ağırlık %40"*).
- **Sınır:** Bu ağırlıklar **veriyle doğrulanmış katsayılar değil**, aşırı öğrenmeyi engelleyen
  ihtiyatlı seçimlerdir. Gerçek kalibrasyon `/basar` → *Model karnesi* doldukça görülecek;
  oradaki sonuçlara göre katsayılar güncellenecek.

## v19 · PWA (ana ekrana ekle) + telefon bildirimi (web push)

- **PWA:** `src/app/manifest.ts` → `/manifest.webmanifest`; ikonlar `public/icons/` (192, 512, maskable
  512, apple-touch 180). `standalone` mod, dikey yön, siyah-yeşil tema. `public/sw.js` service worker
  uygulama kabuğunu kurar — **sayfa/API yanıtları önbelleklenmez** (oranlar bayatlamasın); yalnız
  çevrimdışıyken sade bir "bağlantı yok" sayfası gösterilir. Böylece kupon/live veri hiçbir zaman
  eski hâliyle görünmez.
- **Web push:** `web-push` + VAPID. Anahtarlar **ortam değişkeninde** durur (`VAPID_PUBLIC_KEY`,
  `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`) — repoya yazılmaz.
  - `GET /api/push/key` → istemciye açık anahtar + kayıtlı cihaz sayısı
  - `POST/DELETE /api/push/subscribe` → aboneliği kaydet / sil
  - `POST /api/push/test` → tüm kayıtlı cihazlara deneme bildirimi
  - Abonelikler PostgreSQL varsa `gr_push_subs` tablosunda, yoksa `.data/push.json` dosyasında.
- **Kendiliğinden gönderim:** `pushNotification()` (yeni kupon, kupon başladı, sonuç) artık aynı
  metni **telefon bildirimi** olarak da yollar; akışı bloklamaz, hata olsa bile kupon üretimi devam eder.
  404/410 dönen ölü abonelikler otomatik silinir.
- **Arayüz:** Zil → *Telefon bildirimi* satırı: **Aç / Kapat**, durum metni ("Açık · bu cihaz kayıtlı",
  "Tarayıcıda engellenmiş", "iPhone: önce Ana Ekrana Ekle") ve açıkken **Test bildirimi gönder**.
- **iOS not:** iPhone'da web push yalnız **iOS 16.4+** ve **Ana Ekrana Ekle** ile çalışır; uygulama
  bunu algılayıp kullanıcıya doğru yolu yazar. Android/Chrome ve masaüstünde doğrudan çalışır.
- **Metin kuralı:** Başlık ≤ ~60, gövde ≤ ~110 karakter; bildirim tamamen okunur olacak şekilde kısa.

## v20 · "banko" kupon: kupon başına 3 maç → 2 maç

- **Neden:** kupon olasılığı seçimlerin çarpımıdır. 0.70 × 0.70 × 0.70 ≈ **%34**, 0.70 × 0.70 ≈ **%49**.
  3 maçlık kupon birkaç günde bir tutuyordu; 2 maç hem tutma olasılığını belirgin artırıyor hem de
  kazancı öngörülebilir kılıyor. Bu yüzden kupon boyu tek sabitten yönetiliyor:
  `COUPON_SIZE = 2` (`src/lib/coupon-types.ts`).
- **Kurallar aynı:** her türden günde **tek kupon** (gol / korner / İY 0.5), riskli maç kupona girmez,
  aynı maç iki kuponda tekrar etmez, 2 güvenli maç yoksa o kupon oluşmaz.
- **Arayüz:** kart başlığı artık **"2 maçlık banko · tek kupon"**; boş durumda "2 güvenli maç
  oluştuğunda kupon otomatik kurulur" yazar. `/basar` maç sayısını kuponun kendisinden okur.
- **Ölçülen etki (14.12.2026, aynı maç havuzu):**

  | Kupon | 3 maç (eski) | 2 maç (yeni) |
  |---|---|---|
  | Gol 2.5 üst | %25 | **%39** |
  | Korner 8.5 üst | %36 | **%59** |
  | İY 0.5 üst | %44 | **%60** |

- **Model sürümü:** `poisson-radar-3.1+banko` — tahmin günlüğünde hangi kuponun hangi sürümle
  kurulduğu kayıtlı kalır (eski 3 maçlık kuponlarla karışmaz).
- **Not:** kupon boyu değişikliği yeni kurulan kuponlara uygulanır; gün içinde kurulmuş kupon
  değiştirilmez (günde tek kupon kuralı).

## v21 · "Karışık" sekmesi (görseldeki gibi tahmin listesi)

- **Ayrı buton:** üstteki üç kupon butonunun yanına **Karışık** sekmesi eklendi. Kupon değil,
  **günün 5 maçı için tek tek tahmin** listesi gösterir (`MIXED_PER_DAY = 5`).
- **Karışık pazarlar:** her maç için skordan notlanabilen pazarlardan **en güvenli** olanı seçilir:
  `2.5 ÜST` · `KG VAR` · `EV 1.5 ÜST` · `DEP 1.5 ÜST`. Olasılıklar takım xG'lerinden Poisson ile
  hesaplanır (KG = iki takımın da gol atma olasılıklarının çarpımı; ev/deplasman 1.5 üst = ilgili
  takımın 2+ gol atma olasılığı). Eşik %62; pazar çeşitliliği korunur (aynı pazardan en fazla 2).
  `src/lib/mixed.ts`
- **Otomatik notlama:** maç bitince ESPN skorboard'undan skor okunur →
  `2.5 üst` (toplam > 2.5), `KG var` (iki takım da attı), `ev/dep 1.5 üst` (ilgili takım ≥2 gol).
  Ertelenen/iptal maç **İptal** olur, tuttu/tutmadı sayılmaz.
- **Ekran düzeni:** üstte büyük **%isabet** + `X/Y tahmin tuttu` + tarih aralığı + `✓ Tuttu / ✗ Tutmadı`
  çipleri. Satır: `tarih · ev sahibi · ORTA (skor + tahmin etiketi) · deplasman`. **Skor ve tahmin
  etiketi takım isimlerinin tam ortasında** durur; maç başlayınca skor 20 saniyede bir
  `/api/live`'dan tazelenir, canlıyken dakika da yazar. Tahmin tutunca etiket **yeşil**, tutmayınca
  **kırmızı**, ertelenince "İptal" (soluk), oynanırken mavi (canlı) olur. Tutan satırın zemini de
  yeşile, tutmayan kırmızıya döner.
- **Dürüstlük:** yüzde yalnız **sonuçlanmış** tahminlerden gelir; ilk gün `—` gösterilir.
  Hiçbir oran/başarı sayısı uydurulmaz (görseldeki "%90 · 18/20" tarzı bir iddia yok).
- **Kalıcılık:** `.data/mixed.json` + PostgreSQL `gr_mixed_picks` (yeniden başlamada geri yüklenir).
- **Kural notu:** "1.5 üst" burada **takım bazlı** (ev sahibi/deplasman 1.5 üst). Toplam gol 1.5
  ve İY 1.5 hatları hâlâ üretilmiyor.

## Komutlar

```bash
npm install
npm run dev                      # http://localhost:3000
npm run build && npm start       # üretim
npm run typecheck                # tsc --noEmit

npx next typegen
npm exec tsc -- --noEmit --pretty false
npm run build                    # üçü de hatasız geçer
```

## API

```bash
curl -s localhost:3000/api/matches | head -c 400        # günün tüm maçları + model çıktıları
curl -s "localhost:3000/api/matches?state=live"          # yalnız canlı
curl -s localhost:3000/api/predict/<espn-event-id>       # tek maç analizi
curl -s localhost:3000/api/health                        # health check + veri kaynağı durumu
```

## Mimari

```
src/
  app/
    page.tsx                 # Ana Sayfa
    canli/ guvenilir/ korner/ takip/ mac/[id]/
    api/{matches,health,predict/[id]}
    globals.css              # mobil uygulama arayüzü (harici font/CDN yok)
    icon.svg
  components/                # TopBar, BottomNav, SignalRow, PickRow, LiveCard, Gauge, Crest, RadarChart…
  lib/
    espn.ts                  # ESPN istemcisi + lig listesi + cache
    analysis.ts              # maç analizi, sinyal ve öneri üretimi
    feed.ts                  # günün feed'i, seçiciler, isabet istatistikleri
    model.ts                 # Poisson / Dixon-Coles / canlı güncelleme
    format.ts, types.ts
  db/, scripts/seed.ts       # opsiyonel: eski demo veri arşivi (canlı modda kullanılmaz)
drizzle/                     # eski şema migration'ları (opsiyonel)
render.yaml                  # Render servis tanımı
DEPLOY.md / DEPLOYED.md      # kurulum ve canlı ortam kaydı
```

> `src/db`, `scripts/seed.ts` ve `drizzle/` canlı ESPN modunda **kullanılmaz**; demo/arşiv amaçlı
> bırakıldı. Uygulamanın çalışması için veritabanı gerekmez.

## Yasal not
ESPN verisi ESPN'in açık uç noktalarından okunur; ticari kullanım için ESPN şartlarını kontrol edin.
Bu proje ESPN ile bağlantılı değildir.
