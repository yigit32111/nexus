# NEXUS geliştirme durumu

## Yönetim paneli · 1 Ocak 2027

Genel bakış ekranı hesapları, günlük kota ve bütçeyi, açık destek taleplerini özetler. Eksik kayıtlarda kalan hak gösterilmez. Üyelik, maliyet, sistem durumu, bilgi havuzu ve kişisel API yönetimi ayrı ekranlarda açılır. Sistem sahibine özel sayfaların yetkisi sunucuda denetlenir. Satışa hazırlık kartı ve bağımsız görsel stüdyosu kaldırıldı. Sohbetten görsel üretme izinleri, kayıtlı görseller ve ödeme kontrolleri korunuyor. Bu değişiklik veritabanı geçişi gerektirmez.

## Çalışma modunda tek sohbet · 1 Ocak 2027

[PR #474](https://github.com/yigit32111/nexus/pull/474) ile 14 araçlık menü kaldırıldı. Araştırma, fonksiyon soruları, belgeler ve çalışma materyalleri mevcut sohbette yanıtlanıyor. Desteklenen fonksiyon çizimlerinde grafik doğrudan mesajın içinde gösteriliyor. Düzenleme ve indirme gibi ek eylemler kullanıcı seçimine bağlı. Kod çalıştırma ve çoklu model kullanımı gibi işlemlerin kontrol adımları korundu. Açıkça istenen düzenleyiciler ve eski bağlantılar aynı çalışma alanında kullanılabiliyor. 1.550 birim testi ile Chromium ve WebKit kontrolleri geçti.

## Açılış animasyonu · 1 Ocak 2027

Tarayıcı ve kurulu uygulama aynı sekme oturumunda açılış videosunu yalnızca ilk girişte oynatır. Arka plana geçiş videoyu kapatır. Geri dönüş, sayfa değişimi ve yenileme videoyu yeniden başlatmaz. Oturum depolaması engellenmişse video atlanır. Mobil ve genel tarayıcı testleri bu davranışı, video oynatma engelini ve azaltılmış hareket tercihini kapsıyor.

## Başlatma ve yayın güvenliği · 1 Ocak 2027

[PR #470](https://github.com/yigit32111/nexus/pull/470) dfccc01 ile main'e alındı ve Render Virginia'ya dağıtıldı. Supabase Preview bu main commit'inde Virginia üzerinde başarılı.

Bu commit'ten çıkan geliştirme dalı ilk ziyarette gereksiz oturum kurulumunu ve sıralı Redis beklemesini kaldırıyor. Yayın öncesi birleşmiş PR ve iki commit üzerindeki on zorunlu kontrol doğrulanıyor. [İşletim adımları](docs/phase-5/startup-and-release.md) içinde doğrulama yöntemi var. GitHub kural yazımı 403 döndü. Render sağlık yolu ve GitHub kuralının etkinleştirilmesi yönetim erişimi bekliyor. Ücretsiz planın uyku davranışı devam ediyor.

## Supabase Preview · 31 Aralık 2026

[PR #469](https://github.com/yigit32111/nexus/pull/469) birleştirildi, Render üzerinde 2ec378b doğrulandı. Bu commit'in Supabase kontrolü eski Tokyo bağlantısına aittir. Virginia'da GitHub main dalı 10.55 UTC'de oluştu. Bağlantı sonrası 14 migration sürümü, adı ve SQL özeti doğrulandı. İzole PostgreSQL 17 kurulum ve geri yükleme testi geçti.

Geliştirme dalında üretim hedefi, test ortamı ayrımı ve migration geçmişi için koruma eklendi. [PR #470](https://github.com/yigit32111/nexus/pull/470) için Supabase uygulaması Virginia'yı hedefledi. Otomatik geçici dallar kapalı olduğu için Preview atlandı. Bu sonuç [işletim kontrolünde](docs/phase-5/virginia-preview.md) başarılı testten ve hedef hatasından ayrı gösteriliyor. Canlı SQL veya kullanıcı verisi değiştirilmedi.

## Hızlı Yanıtlar · 31 Aralık 2026

[PR #468](https://github.com/yigit32111/nexus/pull/468) 30 Aralık'ta birleştirildi. Render Virginia üzerinde b910dc1 doğrulandı. Aşağıdaki eski durumlar kendi tarihlerindeki bulgulardır.

development/8.2.0-quick-answers dalı b910dc1 üzerine kuruldu. Kapalı Türkçe ve İngilizce soru kalıpları, sekmeler arası tercih eşitlemesi ve hata halinde kullanıcı denetimli oy tekrarı eklendi. [Ölçüm sınırları](docs/phase-3/performance-benchmark.md) içinde yerel sonuçlar var. 1.531 test ve ardından iki ayrı geri bildirim testi, lint, TypeScript, Chromium ve WebKit kontrolleri geçti. Bu dal bilgi kaydı onaylamaz, canlı ayar veya veritabanı şemasını değiştirmez.

[PR #469](https://github.com/yigit32111/nexus/pull/469) ilk CI denetiminde geliştirme bağımlılığı js-yaml için [GHSA-2xrw-5p2q-h55j](https://github.com/advisories/GHSA-2xrw-5p2q-h55j) bildirildi. Kilit dosyasındaki 4.3.2 sürümü 4.3.3'e yükseltildi. Yerel npm audit ve npm audit --omit=dev denetimlerinde bulgu kalmadı.

## 8.2.0 sonrası işletim düzeltmeleri · 30 Aralık 2026

[İşletim raporu](docs/phase-5/operational-fixes.md) bağlantı doğrulaması, kişisel API kullanım kaydı, altı sağlayıcının fiyat kapsamı, abonelik toplamı, yönetici raporu ve önbellek değişikliklerini açıklar. 73 odaklı test dahil 1.526 test, lint ve TypeScript geçti. PR #468 ilk denetiminde işaretlenen minimatch güncellendi. İki npm denetimi temiz. Canlı a1efaf3 ve geliştirme dalı ayrıdır. GitHub kuralı eksik, Supabase Preview eski projeye bağlı. Ücretli işlem, veri taşıma veya otomatik bilgi onayı yapılmadı.

## Faz 6 • 8.2.0

[Sürüm paketi](docs/8.2.0.md) #467 üzerine hazırlandı. Yayın durumunu GitHub Actions ve Render kayıtlarından doğrulayın. Aşağıdaki kayıtlar önceki aşamalara aittir.

## Faz 6 öncesi • 29 Aralık 2026

Faz 1–5 main üzerinde birleşti. Render Virginia üzerinde doğrulanan son sürüm 8.1.0, e4ada78. Faz 5 yönetim şeması 20261229132409 ile uygulandı. Aşağıdaki önceki faz notları yazıldıkları tarihe aittir.

[Denetim takip kaydı](docs/phase-5/closeout.md) yeni geliştirme dalının kapsamını ve açık işletim koşullarını içerir. BYOK tercihleri, süreli fiyatlar, kapalı Plus yolu, şema eşlemesi ve bakım, hızlı yanıt ölçümleri, yönetim görünürlüğü ve /healthz eklendi. İzole PG17 kurulum ve geri yükleme provası geçti. Virginia üzerinde yeni migration 20261229191034 uygulandı. Uygulama yayını için PR #467 ve main kontrolleri ile Render dağıtım kaydını esas alın. Faz 6 başlamadı.

## Ayarlar • PR #467

Genel ekranda dil, tema, renk, yoğunluk ve hareket doğrudan erişilebilir. Yanıtlar, ses, harcama limiti, talimatlar ve hızlı yanıtlar açılır satırlarda. Altyapı bilgileri Sistem bölümünde. Geçmiş silme seçenekleri Hesap ve veri içinde kapalı başlar. Tercihlerin saklanma biçimi, fiyatlar ve izinler değişmedi.

Önceki e2796b4 üzerinde 1.509 yerel test ve 13 GitHub kontrolü geçti. Supabase Preview atlandı. Yeni ayarlar için ayrı klavye, dar ekran, Türkçe ve İngilizce kontrolleri eklendi. Son kontrol durumu [PR #467](https://github.com/yigit32111/nexus/pull/467/checks) üzerinde izlenir.

## Tarihsel faz notları

Faz 1 uygulama ve yerel temel doğrulama tamamlandı. Canlı sürüm 8.1.0 (835b5b9), hedef 8.2.0, dal development/8.2.0-phase-1. Üretim nexus-virginia. Faz 1 öncesi main, fiyatlar, veriler ve sürüm değişmedi.

- [x] İki depo, 44 özellik, AI akışı, maliyet, güvenlik, DB ve kapasite incelemesi
- [x] Redis iptali, sohbet dizi tahsisi, SDK CI tekrarı ve üç yeni regresyon
- [x] Lint, TypeScript, build, 1446 test, SDK, SQL, smoke, üç motor ve 10 boyut
- [x] [13 inceleme belgesi](docs/phase-1/system-audit.md), [bulgu kaydı](docs/phase-1/technical-debt.md) ve [yol haritası](ROADMAP.md)
- [x] Yayın kararı öncesi [PR kontrollerinin](https://github.com/yigit32111/nexus/pulls?q=is%3Apr+head%3Adevelopment%2F8.2.0-phase-1) son SHA üzerinde başarılı olduğunu doğrula. PR main yayın kapısının yerine geçmez.
- [ ] Kalan işletim kontrolleri, geri yükleme provası ve gerçek cihaz kabulü

Sonraki aşama için [koşullar](docs/phase-1/phase-2-readiness.md). Faz 1 PR #462 için 13 kontrol geçti, Supabase Preview atlandı. Kullanıcı onayı ile a0fe79c üzerinde birleştirildi. Yerel 102 Chromium ve WebKit senaryosu geçti.

## Faz 2 • development/8.2.0-phase-2-byok

- [x] Faz 1 belgeleri, CI, branch ve merge SHA kontrol edildi. Üretim Virginia, Render otomatik dağıtımı kapalı. BYOK için canlı migration veya deployment yok.
- [x] 12 sabit sağlayıcı adresi, ortak türler, katalog, ücret ve akış dönüştürücüleri eklendi. Gerçek sağlayıcılar doğrulanmadı.
- [x] AES-GCM zarfı, sürümlü harici anahtar halkası, servis erişimli RLS ve atomik kişisel bütçe migration taslağı eklendi. Yalnız izole DB'de sınanacak.
- [x] Bağlantı yaşam döngüsü, metadata, bütçe, tercih ve yalnız sahip için toplu yönetim API'leri hazır. API erişim matrisi genişletildi.
- [x] /api/chat kimlik, hız, Work ve geçmiş doğrulamasından sonra kişisel kaynağı ayırıyor. Ayrı SSE ve JSON dönüşümü, kullanım kaydı, iptal ve yinelenen istek koruması eklendi.
- [x] API Bağlantıları sekmesi, maskeleme, anahtar değişimi, limitler, model filtreleri ve sağlayıcıya metin aktarımı onayı eklendi.
- [x] Kişisel panel ve owner için kimliksiz toplu metrikler, dağıtım anahtarları ve günlük/haftalık/aylık grafikler eklendi.
- [x] Sağlayıcı fixture, anahtar yaşam döngüsü, PostgreSQL eşzamanlılık ve tarayıcı regresyonları yazıldı. Mevcut testler korundu.
- [x] 1472/1472 birim ve servis testi, PostgreSQL 17, yerel smoke, SDK, lint, TypeScript, production build ve Chromium/WebKit kişisel API fixture geçti.
- [x] [13 belge](docs/phase-2/byok-architecture.md), [test sonuçları](docs/phase-2/test-results.md) ve [Faz 3 sınırları](docs/phase-2/phase-3-readiness.md) kaydedildi.
- [ ] [PR kontrolleri](https://github.com/yigit32111/nexus/pulls?q=is%3Apr+head%3Adevelopment%2F8.2.0-phase-2-byok) ve sürüm öncesi [gerçek sağlayıcı kabulü](docs/phase-2/production-readiness.md) ayrı doğrulanmalı.

Kişisel metin yolu kapalı önizleme. Özel uçlar, fiziksel cihaz kabulü ve gerçek sağlayıcılar onaylanmadı. Faz 2 merge, yayın, production migration ve Faz 3 yapılmadı.

## Faz 3 • development/8.2.0-phase-3-cache

- [x] #462 ve #463 birleşti. Başlangıç ee685ed. Önceki özel cache, Redis, kişisel retrieval ve faturalama akışı incelendi.
- [x] Kapalı ortak havuz ve izole doğrulama. Canlı dağıtım yok.
- [x] Sınırlı niyet sözlüğü, L0–L3, kill switch, gölge modu, ücretsiz Auto kontrolü ve ayrı kullanım ölçümü eklendi.
- [x] Owner kütüphanesi, politika ve sürüm işlemleri, yerel kullanıcı izinleri, imzalı bildirim ve hızlı yanıt ayrıntıları bağlandı.
- [x] 1486 test, build, typecheck, lint, smoke, izole pgvector, tarayıcı ve 1384 sentetik örnek [sonuçları](docs/phase-3/test-results.md).
- [x] [Maliyet](docs/phase-3/cost-savings.md), [yayın sınırları](docs/phase-3/production-readiness.md) ve Faz 4 hazırlığı belgelendi.
- [ ] Doğal veri kalibrasyonu, çok sunuculu tatbikat, staging ve insan onayı gerekiyor. Birleştirme, üretim migration, dağıtım ve Faz 4 yapılmadı.
- [x] PR [#464](https://github.com/yigit32111/nexus/pull/464) açıldı. Taze şemada service_role vektör izni düzeltildi. Redis kilit süresi ve arşiv işlemi doğrulandı.

## Faz 4 • development/8.2.0-phase-4-router

- [x] Faz 3 PR #464 açık. Başlangıç c46d64e, önceki dallara yazma veya merge yok.
- [x] Mevcut Auto, fiyat sınırları, Smart Context, kişisel anahtar, ortak cache ve model sağlık yolları incelendi.
- [x] Auto için kapalı, gölge ve aktif seçim, çıktı sınırı, sınırlı pencerede ayrık TTFT ve toplam süre, fiyat sürümü ve deneme telemetrisi eklendi.
- [x] Bağlama duyarlı eski alıntı sıkıştırması, owner sağlık ve maliyet paneli ve salt okunur /api/admin/routing eklendi.
- [x] Node 22 ile 1496/1496 test, lint, TypeScript, build, smoke, 1080 sentetik seçim ve 31 mesajlı örnek [sonuçları](docs/phase-4/validation.md).
- [ ] Gerçek yanıt kalitesi, owner tarayıcı kabulü ve çoklu instance değerlendirmesi açık. Üretim ve Faz 5 değişmedi.

## Faz 5 • development/8.2.0-phase-5-admin

- [x] #463, #464 ve #465 birleşti. 80e737b Virginia'da. Önceki yayın notları kendi fazlarının bitiş anını gösterir.
- [x] Virginia proje adresi canlı istemciden doğrulandı. BYOK ve cache şemaları izole PostgreSQL 17 + pgvector denemesi sonrası uygulandı. 11 tabloda RLS, tarayıcı erişimi kapalı, işlevlere genel erişim yok. 10 katalog kaydı yönetici incelemesinde.
- [x] 50 hedefli test ve 8 paralel talepte tek bütçe kabulü geçti. Render'da 12 sağlayıcı izni, sürümlü anahtar halkası, kullanıcı tercihli hızlı yanıtlar, Router 2.0 ve sıkıştırma yapılandırıldı. Gerçek anahtar veya ücretli sağlayıcı testi yapılmadı.
- [x] Faz 5 raporu için yalnız service_role ile çağrılan, kimlik veya içerik döndürmeyen toplu SQL işlevi ve izole izin testi eklendi.
- [x] Render dep-dcppp0t6e07s73emmnt0 canlı. Önceki ortam anahtarları korundu. 29 yeni ayar adı doğrulandı. Sekiz anonim sayfa kontrolü başarılı. BYOK, cache ve router oturumsuz erişimi 401 ile reddetti.
- [x] [Admin Center 4.0 ilk kapsamı](docs/phase-5/admin-center.md) geliştirme dalında. Sahip için servis görünümü, son 24 saat toplu denetim sayıları ve geciken istek uyarısı. Lint, 1500/1500 test, izole SQL, Chromium ve WebKit'te 320 ve 1280 piksel rapor testi geçti.
- [ ] Yeni panelin gerçek sahip oturumuyla kabulü, Faz 5 rapor migration'ı ve Faz 5 dağıtımı yapılmadı. Havuzdaki taslaklara insan onayı, BYOK için gerçek sağlayıcı doğrulaması ve fiyat tavanları gerekiyor. Resmî sürüm 8.1.0.

## Fazların kabul durumu

| Faz | Doğrulanan çalışma | Kalan işler |
|---|---|---|
| 1 | Denetim, stabilizasyon ve regresyonlar canlıda | [Altı açık bulgu](docs/phase-1/technical-debt.md), geri yükleme ve gerçek cihaz provası |
| 2 | 12 sağlayıcı izni, BYOK kasası ve şema canlıda | [Gerçek sağlayıcı kabulü](docs/phase-2/production-readiness.md), fiyat tavanları ve anahtar kurtarma provası |
| 3 | Ortak önbellek açık, kişisel tercih ve inceleme zorunlu | 10 taslak insan onayını bekliyor. [Sentetik ölçümler](docs/phase-3/performance-benchmark.md) doğal trafik doğrulaması sağlamıyor |
| 4 | Router ve sıkıştırma açık | [Gerçek çıktı kalitesi](docs/phase-4/validation.md), maliyet farkı ve çoklu sunucu ölçümü |
| 5 | [PR #466](https://github.com/yigit32111/nexus/pull/466) üzerinde rol denetimi, sağlayıcı izinleri, işlem raporu ve çakışma kontrolü | Dağıtıldı. Sahip oturumuyla canlı kabul açık |
| 6 | Başlanmadı | Web 8.2.0 resmî sürümü |
| 7–8 | [Mimari hazırlık](docs/phase-1/desktop-readiness.md) | Tauri uygulaması ve Windows EXE/MSI paketleri |
| 9–14 | [Yol haritası](ROADMAP.md) | Ürün kapsamı ve geliştirme |

Faz 5 için izole PostgreSQL'de aynı başlangıç ayarını kullanan dört paralel güncellemenin biri işlendi, üçü çakışma olarak kaydedildi. Denetim kaydı başarısız olunca politika değişikliğinin geri alındığı doğrulandı. Bu provada üretim politikası değiştirilmedi.

## CI eşzamanlılığı

PR #467 üzerinde tam sistem çalışmasının çağırdığı kredi, destek ve benchmark işleri ile bağımsız PR çalışmaları aynı iptal grubunu kullandı. Grup anahtarlarına çağıran iş akışı eklendi. Üç akış için regresyon kontrolü geçti. Testler ve dağıtım kontrolleri korundu. Supabase Preview bu dal için atlandı. GitHub uygulaması eski Tokyo projesine işaret ediyor. Virginia’da 14 kayıtla dosyaların sürüm eşlemesi ve son SQL gövdesi doğrulandı. RLS açık, tarayıcı rolleri bakım tablosuna erişemiyor. Otomatik şema yayını için proje bağlantısı düzeltilmeli.
