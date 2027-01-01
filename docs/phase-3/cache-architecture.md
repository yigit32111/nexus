# Ortak bilgi akışı • 8.2.0 geliştirme

[Faz 1](../phase-1/cache-review.md) yerel ve dağıtık özel yanıt, araştırma, model sağlığı ve planlayıcı kayıtlarını ayrı tutar. Kişisel doküman araması freeEmbeddingAvailable ile katalog ücreti kontrol eder. Ortak katman bu belgeleri veya hesap HMAC anahtarlarını okumaz.

1. validation.ts oturumu, hesabı, hız limitini, Work yetkisini, geçmişi ve hedefi kontrol eder. BYOK önce ayrılır. Tek iletili Auto için [izin filtresi](cache-eligibility.md) çalışır.
   Sunucu, oturum kimliğine göre sistem sahibi için `nexus_cache_manual_active`, diğer hesaplar için `nexus_cache_manual_shared` görünümünü kullanır. İkinci görünüm yalnızca `manual_audience='all'` iken etkin kayıtları döndürür. Soru anahtarlarıyla tam eşleşme sunucuda yapılır. Kullanıcı sorusu ya da özeti veritabanı sorgusuna eklenmez. Eşleşme varsa aynı görünümden kimlik ve sürümle cevabı tekrar doğrular. Yıl alanını o anda hesaplar. Eşleşme yoksa katalog yolu devam eder.
2. engine.ts DB politika ve sürümünü okur. Sabitlenmiş L0 doğrudan kütüphaneden döner. Kanonik metin veya onaylı alternatif L1, L2, ardından soğuk L0 kaydını kullanır. L1 süreç başına yaklaşık 64 MiB ve 4096 kayıt üst sınırı ile LRU, 50–60 saniye ömürlüdür. L2 mevcut Render özel ağ istemcisinde nexus:public:v1 alanını, GET ve 120 saniyelik atomik SET PX komutunu kullanır. Burada sadece kamuya açık onaylı içerik vardır. Upstash REST yalnız önceki özel katmanda kalır.
3. Sözlükte anlamı bilinen diğer ifade [L3](semantic-matching.md) için adaydır. Kaynaklı sözlüğün her katmanında kaynak ve cevap sunucu kataloğuyla eşleşmelidir. Son sürüm kontrolü başarısızsa cevap verilmez. [Geçersiz kılma](cache-invalidation.md).
4. L4 mevcut planner, yetki, kişisel cache, bütçe ve provider yoludur. Modelden dönen cevap ortak havuza eklenmez. [Ücretler](billing-integration.md).

[Yönetim](admin-dashboard.md) · [Veri tabanı](database-design.md) · [İzolasyon](privacy-isolation.md) · [Yayın](rollout-plan.md) · [Kabul](production-readiness.md)
