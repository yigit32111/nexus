# NEXUS web araştırması

## İki giriş

İstenen web, hafıza ve SDK dosyaları mevcut. 7.3.0 ana dalından sonra sohbet POST akışının alt adımları [ayrı sunucu modüllerine](7.4-core.md) taşındı. app/api/chat/route.ts hâlâ aynı giriş noktası. Sunucu oturumu, hız, erişim ve bütçe kontrolleri burada başlar.

1. lib/chat/server/planning.ts, automaticIntelligence sonucuna web tercihi, özel bağlam ve mesaj sınıfını uygular. NEXUS_ADVANCED_RESEARCH varsayılan olarak kapalıdır. Açıldığında basit TR/EN kararlar yereldir. NONE otomatik aramayı bastırır, OPTIONAL mevcut planlayıcıya izin verir. REQUIRED, HIGH_STAKES ve DEEP_RESEARCH kısa ve herkese açık konularda aramayı tercih eder. Kapalı web için güncel bilginin doğrulanamadığını açıklama talimatı eklenir.
2. context.ts ve access.ts yetkili bağlamı ve model erişimini hazırlar. routing.ts araştırma kotasını önbellekten önce ayırır. research-orchestrator.ts içindeki gatherEvidence, integratedSearch çağrısını, ek turları ve ayrı anahtarlı nativeResearch geri dönüşünü yönetir.
3. integrated-web-search.ts içinde chat-web-research, birincil belgeler, resmî ürün ve sürüm kayıtları, RSS ve yapılandırılan sağlayıcılar eşzamanlı çalışır. research-collection tamamlanan grupları korur. Tavily anahtarı ve etkinleştirme ayarı varsa Tavily, aksi halde anahtar varsa Brave seçilir. Anahtarsız yolların sonuçları ayrı değerlendirilir.
4. research-fusion sağlayıcı başına bir canonical URL oyu verir. Daha güçlü pasaj kendi kaynağıyla taşınır. research-grounding ve research-facets kapsamı kontrol eder. research-intelligence seçilmiş veriyi birleştirir ve tam pasajlara öncelik verir. Yanıta en fazla altı numaralı kaynak girer.
5. response.ts araştırma yanıtını SSE parçaları birleştikten sonra inceler. Mevcut citation review numaraları ve miktarları denetler. verifyClaims metin desteği, kısmi eşleşme, benzer ifadelerde olası çelişki ve yetersiz kanıt durumlarını ayırır. Alıntı desteği gerçek dünya doğruluğunu kanıtlamaz. İşaretsiz iddiaların tamamı çıkarılmaz. WebSourcePanel kaynak sırasını korur.

app/api/research/route.ts ayrı bir ansiklopedi ve yayın taramasıdır. Wikipedia ve Crossref kullanır. Mevcut JSON sözleşmesi korunur. Bayrak açıkken text/event-stream isteyen istemci sunucunun planlama, arama, okuma, karşılaştırma, bağlantı kontrolü ve hazırlık olaylarını alır. Bağlantı kontrolü URL sözdizimini denetler. Derin seçenek bu ekranda aday sayısını artırır. Sohbetin çok turlu planlaması ayrı çalışır.

## Sınırlar

| Mod | Sorgu tavanı | Sıralama havuzu | Tur tavanı | Süre |
|---|---:|---:|---:|---:|
| QUICK | 2 | 5 | 2 | 4,5 sn |
| STANDARD | 5 | 15 | 3 | 14 sn |
| DEEP | 12 | 40 | 7 | 35 sn |

İstek süresi daha kısaysa öncelik ondadır. Her ek sorgu için kota gerekir. Girdi değiştirilmeden ayrı konu terimleri eklenir. Eksik kanıt, resmî kaynak ve çelişki sinyalleri yoksa durulur. Havuz sınırı birleştirilen benzersiz adaylara uygulanır. Paralel yanıtların ham satır sayısı daha yüksek olabilir. İlk iki turdan sonra anahtarlı arama yapılmaz. Aynı ücretli istek belirsiz sonuçta tekrarlanmaz. research-provider iptal, süre aşımı, HTTP hatası, Retry-After ve üstel bekleme ile sonraki istekleri sınırlar. Sağlık bilgisi süreç içidir. Harici sağlayıcının iptalden önce başlattığı işin ücretini geri almak mümkün olmayabilir.

## Kalite ve güvenlik

- En çok 40 adayın başlığı ve URL'si doğrulanır, izleme parametreleri tekilleştirme anahtarından çıkarılır. İşlevsel parametreler korunur. Girdi ve serileştirilmiş URL için sınırlar 600 mantıksal UTF-16 birimi ve 5.400 fiziksel birimdir. Yüzde kodlu ASCII dışı UTF-8 dizileri mantıksal uzunlukta açılır. HTTPS, kimlik, port ve host kontrolleri sürer. Kaynak bağlantısı otomatik indirme izni vermez. Bağlantı okuma ayrı public-link-reader sınırındadır.
- sourceQuality sinyalleri sırasıyla sözcük ilgisi, otorite, kanıt, güncellik, bağımsızlık tahmini ve bütünlüktür. Genel ağırlıklar %30/20/15/15/10/10. Haber, tarih, akademik ve API görevlerinde değişir. Reklam cezası ve RRF katkısı ayrıdır. Alan adı ve sözcük benzerliği yayıncı bağımsızlığını kesinleştirmez. Semantik web vektörü kullanılmaz.
- Aktif sohbet ve hafıza metni arama planına eklenmez. İsteğe bağlı yerel hosting eşlemesi yalnızca sabit teknik sözcükler üretir. Kimlikler, bütçe ve serbest metin eklenmez. Tanınan özel proje etiketleri serbest aramayı durdurabilir. Bilinmeyen özel isimlerin tamamını belirleyen bir filtre yoktur. Harici içerik untrusted_reference_data içinde veri olarak işlenir. Araç yetkileri ve ödeme kararı sunucuda kalır.
- Bağlam sıkıştığında cevap rezervi, zorunlu içerik, geçerli kullanıcı turu ve kaynak sırası korunur. Bilinen katalog modeli için bağlam ve çıktı tavanı kullanılır. UTF-8 bayt hedefleri ihtiyatlıdır. Son kapasite kontrolü mevcut model yönlendiricisindedir.

## Önbellek ve ölçüm

Kullanıcı hesabı ayrı anahtar sınırıdır. research-v9 yükü NFC sorgu, konu, güncellik, manuel seçim, haber aralığı, çoklu tur, dil, mod, sağlayıcı ve İstanbul zaman bölgesini içerir. Yerel varsayılan kapasite 100 giriş ve 512 KiB. Fiyat 45 sn, haber 180 sn, ürün 15 dk, belge 1 saat ve genel bilgi 6 saat hedefleridir. Güncel ve tarih aralıklı aramalar önbelleği tamamen atlar. Başarılı boş Tavily yanıtı, tek tur ve etkin native geri dönüş yoksa 10 sn saklanabilir. Hatalar boş sonuç diye yazılmaz.

Şifreli Redis için distributedResearchCache yalnız açık tercihle, hafıza kapalıyken ve tek turlu sabit tanımlarda etkinleşir. Eski yerel tanım, yalnız aynı hesabın etkin yenilemesi sırasında 30 sn etiketli sunulabilir. Arka planda yeni ücretli istek başlatılmaz. Yerel invalidate ve anahtar sürümü değişimi kullanılabilir. Birleştirme aynı Node sürecindeki okuyucularla sınırlıdır. Bir okuyucunun iptali diğerini kesmez.

Model benchmark yönetici paneli son 512 sayısal gözlemi süreç başına raporlar. Ham sorgu ve kimlik eklenmez. Alınan örnekler üzerinden gecikme, hata, isabet, aday, seçilen, tekrar ve çelişki sayıları hesaplanır. Kapsam ve maliyet sınırlamaları [değerlendirmede](research-evaluation.md) belirtilmiştir.
