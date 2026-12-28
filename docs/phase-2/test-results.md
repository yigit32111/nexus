# Doğrulama

Uygulama commit'i 7a25b0c, Node 22.24.0. Üretim anahtarı, canlı inference, gerçek hesap veya canlı DB migration kullanılmadı.

|Kontrol|Sonuç|
|---|---|
|npm ci --ignore-scripts --no-audit --no-fund|Geçti|
|npm run lint -- --max-warnings=0, npx --no-install tsc --noEmit|Geçti|
|npm test|1472/1472, sıfır atlanan, 54,67 sn. Faz 1 1446 idi.|
|tests/byok.test.mjs|20/20. 12 sağlayıcı fixture, fiyat ve kimlik ayrımı, iptal, hata gizliliği, zarf ve rotasyon|
|tests/byok-chat.test.mjs|6/6. Gerçek kişisel chat servisi, sahte taşıma ve DB. Plan etiketleri, izin, ücret ayrımı, kapalı durum ve tekrar|
|tests/byok.sql ve byok-concurrency.sh|Ağsız PostgreSQL 17, RLS izinleri, sahiplik, silme, günlük, aylık, istek sınırı ve uyarı. Sekiz eşzamanlı istekte bir kabul|
|tests/browser-byok.mjs|Chromium ve WebKit 320 px sahte API ile modal, Escape, dil, anahtar temizliği, bağlantı, seçim, onay ve kaldırma geçti. Gerçek cihaz ve tüm tema durumları doğrulanmadı.|
|npm run build, check-client-boundaries, ci-production-smoke|Geçti. 491 kaynak ve 69 statik varlık. 39 route dosyası ve 58 HTTP metodu. Catch-all alt yollarının tamamı için ayrı uçtan uca oturum testi yok.|
|SDK, runtime graph, migration adları, npm audit|Geçti. 491 düğüm, 1272 kenar, 24 dinamik import, 0 döngü. İki eski SQL adı uyarısı. 0 npm bildirimi.|

İlk SQL denemesinde day alias'ı tırnaklandı. Üç kaynak biçimi kontrolünü korumak için Work koşul sırası ve dashboard bölüm seçimi düzenlendi. Host WebKit kütüphaneleri yerine sabit Playwright container kullanıldı. İlk smoke değişen commit kimliğini yakaladı. Aynı SHA ile yeniden build ve smoke geçti.

Tüm statik JS 1973970 → 2017150 bayt, CSS 216297 → 219263 bayt. Tüm parçaların toplamı, ilk ekran aktarımı değil. Beş tuşta ilave başlık çizimi 0 → 0. Sabit yerel 176 istek × 3, eşzamanlılık 8, hatalar 0. Son tur P50/P95/P99 35/86/130 → 47/165/237 ms. Benzer yükte ikinci tur 37/136/346 → 57/167/270 ms. Ortam değişkenliği ve küçük örneklem nedeniyle performans eşitliği iddia edilmiyor. Canlı sağlayıcı TTFT veya Redis performansı ölçülmedi.

GitHub kontrolleri PR üzerinde izlenir. Gerçek sağlayıcı sözleşmesi ve canlı yetki doğrulaması [ayrı kabul](production-readiness.md) gerektirir.
