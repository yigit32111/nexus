# Admin Center 4.0 • ilk kapsam

Sistem sahibi /admin içindeki **Servis durumu** bölümünden BYOK yönetimine, bilgi havuzuna ve etkin yönlendirme raporuna ulaşır. Mevcut yönetici listesi ek yetki kazanmaz. Kimlik ve owner kontrolü sayfada, özet sorgusu sadece sunucuda çalışır. Tarayıcıya açık yeni API bulunmaz.

## Raporun anlamı

- İzinli sağlayıcı sayısı sunucu anahtar yapılandırmasını, sağlayıcı izinlerini ve yönetim politikasını birlikte kullanır. Bağlantı kabulü ayrı gösterilir. Sayı, dış sağlayıcıların çalışma süresi veya anahtar doğrulaması hakkında bilgi vermez.
- Bilgi havuzunda yalnız doğru model sürümünde, süresi ve kategori TTL'si geçerli VERIFIED kayıtlar sayılır. Kullanıcı tercihi, bağlam ve gizlilik süzgeci her istekte ayrıca denetlenir.
- Son 24 saatte denetim kaydına geçen bağlama, anahtar değiştirme, kaldırma ve BYOK ayar güncellemeleri başarılı ve başarısız olarak ayrılır. Kayıtlara girmeyen erken retler sayılmaz. Özet oturum kimliği, sağlayıcı anahtarı, model veya mesaj göndermez.
- Son 24 saatte başlayıp beş dakikayı geçen bekleyen istekler manuel maliyet incelemesi gerektirir. Otomatik ödeme düzeltmesi veya yeniden deneme yoktur.
- Rapor yüklenemezse ayrı uyarı ve yenileme bağlantısı gösterilir. Diğer yönetim bölümleri yüklenmeye devam eder.

## Kurulum ve geri dönüş

BYOK ve ortak bilgi şemalarından sonra 20261229121000_nexus_admin_operations.sql uygulanır. İşlev SECURITY INVOKER ve yalnız service_role çağrısına açıktır. Rapor verileri anlık okunur. Yeni kişisel veri tablosu yoktur. Önceki web kodu işlevi çağırmaz. Geri dönüşte web kodunu geri almak yeterli, kayıt silmeyin.

İzole PostgreSQL'de tests/credit-fixture.sql ve tests/cache-fixture.sql sonrası BYOK, global_cache ve admin_operations migration'larını sırayla yükleyip tests/admin-operations.sql çalıştırın. Fixture dosyalarını canlı projede kullanmayın. npm test ve node tests/browser-admin-operations.mjs ile rapor sözleşmesi ve mobil görünüm kontrol edilir.

## Virginia işletim notu

80e737b dağıtımında 12 sabit sağlayıcı izni, BYOK anahtar halkası, Router active, sıkıştırma ve isteğe bağlı hızlı yanıtlar yapılandırıldı. Dış sağlayıcılara ücretli doğrulama yapılmadı. Keyfi API adresleri ve otomatik kullanıcı katkısı desteklenmiyor. Fiyat tavanı tanımlanmamış modellerde katı kişisel bütçe çağrıyı durdurur. Kullanıcılar **Ayarlar → API Bağlantıları** bölümünden bağlanır. Anahtar halkasını üzerine yazarak değiştirmeyin. Yeni sürüm eklenirken önceki sürümü koruyun.

Supabase migration aracı Virginia'da nexus_byok için 20261229114054 ve nexus_global_cache için 20261229114104 sürümlerini kaydetti. Depodaki karşılıkları sırasıyla 20261228195000 ve 20261228212000. Şema eşleştirmesinde ismi ve içeriği kontrol edin, aynı DDL'yi tekrar uygulamayın. Faz 5 rapor migration'ı ayrı dağıtılır.

Önbellek izinli trafiğin tamamına yapılandırıldı. 10 Türkçe ve İngilizce taslak için sistem sahibi kaynakları kontrol edip **NEXUS Cache Intelligence** bölümünden kayıt bazında onay vermelidir. İnceleme tamamlanmadan hiçbir taslak paylaşılmaz. Kullanıcı hızlı yanıt tercihi varsayılan kapalıdır. Sorun halinde yönetimden önbellek politikasını durdurun veya BYOK sağlayıcısını kapatın. Anahtarları ve sohbetleri silmeyin.
