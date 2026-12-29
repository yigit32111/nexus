# Admin Center 4.0 • ilk kapsam

Sistem sahibi /admin içindeki **Servis durumu** bölümünden BYOK yönetimine, bilgi havuzuna ve etkin yönlendirme raporuna ulaşır. Mevcut yönetici listesi ek yetki kazanmaz. Kimlik ve owner kontrolü sayfada, özet sorgusu sadece sunucuda çalışır. Tarayıcıya açık yeni API bulunmaz.

## Raporun anlamı

- İzinli sağlayıcı sayısı sunucu anahtar yapılandırmasını, sağlayıcı izinlerini ve yönetim politikasını birlikte kullanır. Bağlantı kabulü ayrı gösterilir. Sayı, dış sağlayıcıların çalışma süresi veya anahtar doğrulaması hakkında bilgi vermez.
- Bilgi havuzunda yalnız doğru model sürümünde, süresi ve kategori TTL'si geçerli VERIFIED kayıtlar sayılır. Kullanıcı tercihi, bağlam ve gizlilik süzgeci her istekte ayrıca denetlenir.
- Son 24 saatte denetim kaydına geçen bağlama, anahtar değiştirme, kaldırma ve BYOK ayar güncellemeleri başarılı ve başarısız olarak ayrılır. Kayıtlara girmeyen erken retler sayılmaz. Özet oturum kimliği, sağlayıcı anahtarı, model veya mesaj göndermez.
- Son 24 saatte başlayıp beş dakikayı geçen bekleyen istekler manuel maliyet incelemesi gerektirir. Otomatik ödeme düzeltmesi veya yeniden deneme yoktur.
- Rapor yüklenemezse ayrı uyarı ve yenileme bağlantısı gösterilir. Diğer yönetim bölümleri yüklenmeye devam eder.

## Kurulum ve geri dönüş

BYOK ve ortak bilgi şemalarından sonra 20261229132409_nexus_admin_operations.sql uygulanır. İşlev SECURITY INVOKER ve yalnız service_role çağrısına açıktır. Rapor verileri anlık okunur. Yeni kişisel veri tablosu yoktur. Önceki web kodu işlevi çağırmaz. Geri dönüşte web kodunu geri almak yeterli, kayıt silmeyin.

İzole PostgreSQL'de tests/credit-fixture.sql ve tests/cache-fixture.sql sonrası BYOK, global_cache ve admin_operations migration'larını sırayla yükleyip tests/admin-operations.sql çalıştırın. Fixture dosyalarını canlı projede kullanmayın. npm test ve node tests/browser-admin-operations.mjs ile rapor sözleşmesi ve mobil görünüm kontrol edilir.

## Virginia işletim notu

80e737b dağıtımında 12 sabit sağlayıcı izni, BYOK anahtar halkası, Router active, sıkıştırma ve isteğe bağlı hızlı yanıtlar yapılandırıldı. Dış sağlayıcılara ücretli doğrulama yapılmadı. Keyfi API adresleri ve otomatik kullanıcı katkısı desteklenmiyor. Fiyat tavanı tanımlanmamış modellerde katı kişisel bütçe çağrıyı durdurur. Kullanıcılar **Ayarlar → API Bağlantıları** bölümünden bağlanır. Anahtar halkasını üzerine yazarak değiştirmeyin. Yeni sürüm eklenirken önceki sürümü koruyun.

Supabase migration aracı Virginia'da nexus_byok için 20261229114054 ve nexus_global_cache için 20261229114104 sürümlerini kaydetti. Depodaki karşılıkları sırasıyla 20261229114054 ve 20261229114104. Şema eşleştirmesinde ismi ve içeriği kontrol edin, aynı DDL'yi tekrar uygulamayın. Faz 5 rapor migration'ı ayrı dağıtılır.

Önbellek izinli trafiğin tamamına yapılandırıldı. 10 Türkçe ve İngilizce taslak için sistem sahibi kaynakları kontrol edip **NEXUS Cache Intelligence** bölümünden kayıt bazında onay vermelidir. İnceleme tamamlanmadan hiçbir taslak paylaşılmaz. Kullanıcı hızlı yanıt tercihi varsayılan kapalıdır. Sorun halinde yönetimden önbellek politikasını durdurun veya BYOK sağlayıcısını kapatın. Anahtarları ve sohbetleri silmeyin.

## BYOK yetkileri ve eşzamanlı düzenleme

- Sistem sahibinin GET /api/byok/admin yanıtındaki permitted dizisi, ortam bayrakları ve geçerli anahtar halkasının izin verdiği sağlayıcıları içerir. flags içindeki seçimler bu listeyi daraltır. Kapalı bir sunucu izni panelden aşılamaz.
- PUT /api/byok/admin güncel enabled, accepting ve disabled seçenekleriyle birlikte expected alanında son okunan flags değerini ister. Eski istemcide paneli yenileyin. HTTP 409 POLICY_CHANGED alınırsa istemci son durumu getirir. Değişiklik otomatik tekrarlanmaz.
- nexus_admin_set_byok işlevi satırı güncellerken eski değerleri karşılaştırır. Başarılı yazım ve denetim kaydı aynı transaction içindedir. Güncel olmayan yazımlar ayrı bir başarısız işlem olarak kaydedilir. İşlev yalnızca service_role için erişilebilirdir. Aktör bilgisi doğrulanan sunucu oturumundan gelir.
- Sunucu ayarı, BYOK genel izni ve sağlayıcı düğmesi birlikte değerlendirilir. Kabul izni yalnızca yeni bağlantıları etkiler. Kişisel kullanım tutarları tahmini tasarruf yerine kendi kapsamıyla gösterilir. Hata oranının paydası sonuçlanmış isteklerdir.
- Kaydedilen politika ve bilgi havuzu değişiklikleri sunucu raporunu yeniler. “Raporu yenile” aktif filtreleri koruyarak güncel veriyi yeniden ister.
