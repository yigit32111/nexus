# NEXUS Cache Intelligence

Owner yetkisiyle /admin içinde Aç / Yenile seçin. GET /api/cache oturuma ait X-Nexus-Chat-Account başlığı gerektirir. POST ayrıca aynı origin, 8192 bayt üst sınırı ve işlem başına doğrulama uygular. Süreç ve hesap başına 40/dk. Platform yönetimi owner ile sınırlıdır. Tek istisna oturumlu kullanıcıya imzalı vote eylemidir.

- Genel bakış UTC 1, 7, 30 gün, isabet, uygun arama, süre, gölge modu ve örnek çıktı token tahmini sunar. İstatistikler yenilemede güncellenir. Son 500 kayıt ve sürüm, 100 popüler kayıt gösterilir.
- Kütüphane içinde dil, kategori, durum veya metin arayın. save doğrulamayı sıfırlar. status ile onaylayın, reddedin, karantinaya alın, kapatın veya mantıksal silin. Önceki VERIFIED sürümü incelemeye geri yüklenebilir.
- policy ile kategori TTL ve izinleri değiştirin. category tek transaction içinde onaylanan kimlik ve sürümleri kilit altında karşılaştırır. Değişen toplu işlemi tekrar inceleyin.
- Sağlık görünümünde Redis, vektör ve sunucu izinlerini kontrol edin. Yeni kaydetme vektörü yeniden oluşturur. Fiziksel HNSW REINDEX yönetici tarayıcısına açık değildir. Bakım için [DB notları](database-design.md).

Süresi geçenleri arşivle eylemi sayıyı gösterir, onaydan sonra expire ile yalnız önizlenen sürümleri EXPIRED yapar. Eski oy ve metriklerin fiziksel temizliği panele açılmaz.
