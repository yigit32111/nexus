# Help Center 2.0 — insan destekli
Giriş yapmadan SSS okunabilir. Hesapla destek talebi ve hata bildirimi açılabilir; kendi taleplerinin durumları ve tek nihai yönetici yanıtı görülebilir. Admin Center > Destek Yönetimi bölümünde sunucu izin listesinde bulunan yöneticiler açık ve incelenen talepleri görüntüler, incelemeye alır ve yanıtla çözer. Çözülen taleplerin yanıtı değiştirilemez. Çok mesajlı sohbet, e-posta bildirimi ve AI müşteri hizmeti yoktur.

Talep başlığı 3–100, açıklama 10–2000 karakter. Kullanıcı başına 24 saatte 3 yeni ve aynı anda 5 açık talep; atomik kullanıcı kilidi ve aynı istek kimliğiyle yeniden gönderim koruması. Liste ilk 50 sonuçla sınırlı. Sunucu oturumu kimliği belirler; istemciden kullanıcı kimliği alınmaz. Veritabanı doğrudan istemci erişimine kapalı. Kullanıcı metni yalnız düz metin olarak gösterilir, hiçbir modele veya dış servise gönderilmez.

## Kurulum
İzole Support CI ve Release CI tamamlanmadan üretimde uygulama yapılmaz. Testler geçtikten sonra yetkili işletme yöneticisi `supabase/setup/support-v2.sql` kurulumunu ayrı olarak değerlendirir. Kurulum hiçbir gerçek talep veya abonelik oluşturmaz. Tablo yoksa destek API'leri 503 döndürür. Hesap silindiğinde talep satırları FK üzerinden silinir; ayrıca yasal saklama ve veri talebi süreçleri işletme yetkilisi tarafından belirlenmelidir. Talep verileri hassas olabileceği için destek alanına parola, API anahtarı, kart bilgisi ve özel sohbet eklenmemelidir.

Canlı müşteri desteği hizmet seviyesi, gizlilik bildirimi ve veri taleplerinin işlenmesi sorumlu yetişkin işletme yetkilisinin onayına bağlıdır. Satış veya tahsilat etkinleştirilmez.
