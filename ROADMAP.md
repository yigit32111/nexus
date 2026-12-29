# NEXUS yol haritası

Faz 1 [durumu](DEVELOPMENT_STATUS.md). Faz 2 kapalı önizleme olarak uygulandı. [Kabul koşulları](docs/phase-2/production-readiness.md). Faz 3 [kapalı önizleme](docs/phase-3/cache-architecture.md). Faz 4 [kapalı geliştirme](docs/phase-4/architecture.md). Faz 5 ve sonrası uygulanmadı. 9–14 için ürün kapsamı verilmedi. Bu satırlar sürüm kabul önerileri, süre veya yeni özellik taahhüdü içermez.

|Faz ve uyum|Değişecek alan → yeni çalışma|DB ve API gereksinimi|Bağımlılık, risk, karmaşıklık|
|---|---|---|---|
|2 BYOK, transport uygun|access, ledger, provider-request → kimlik seçici ve anahtar kasası|RLS'li anahtar referansı, ekle/sil/durum API|KMS, ücret sahibi karışması, yüksek|
|3 Global Semantic Cache, vector var|cache-equivalence, inference → uygunluk ve vektör arama|ayrı TTL tablosu ve sunucu RPC|mahremiyet değerlendirmesi, yanlış hit, yüksek|
|4 Smart Router 2.0, mevcut politika|model-policy, context-budget, model-health → sıkıştırma ve Cost Intelligence 2.0|sürümlü fiyat ve sağlık ölçümü API|kalite değerlendirmesi, anlam kaybı, yüksek|
|5 Admin Center 4.0, mevcut admin|app/admin, permissions → denetim ve rapor görünümü|kısıtlı özet RPC ve audit kayıtları|rol matrisi, veri ifşası, yüksek|
|6 Web 8.2.0, mevcut release gate|check-release, CHANGELOG → RC kanıtı|migration prova ve API sözleşme testi|beş main işi ve geri dönüş, yüksek|
|7 Desktop 1.0.0, SDK kısmen hazır|packages, oturum → Tauri 2, React, TS ve Rust kabuğu|PKCE ve SSE sözleşmesi, yerel depo|WebView2 ve yetenek izinleri, yüksek|
|8 Windows EXE/MSI, kabuk gerekli|Desktop build → imzalama ve paket CI|yeni DB yok, güncelleme manifesti|sertifika, temiz cihaz testi, orta|
|9 Web 8.3.0|router ve SDK → geriye uyumluluk paketi|isteğe bağlı additive şema, API v1 testi|Desktop 1.0 uyumu, orta|
|10 Web 8.4.0|ölçüm servisleri → kapasite raporu|ölçüme göre indeks, API bütçesi|izole yük, regresyon, orta|
|11 Desktop 1.5.0|istemci taşıması → uyum matrisi|yerel şema prova, Web 8.4 sözleşmesi|imzalı güncelleme, sürüm ayrışması, orta|
|12 Web 8.5.0|API ve oturum → geçiş planı|eski alan envanteri, API ömrü|eski istemci desteği, orta|
|13 Desktop 2.0.0|Tauri adaptörleri → yükseltme aracı|yerel veri göçü ve API sürüm uzlaşması|geri dönüş, veri kaybı, yüksek|
|14 Web 9.0.0|sunucu ve SDK → uyumluluk katmanı|çift sürüm API, aşamalı DB geçişi|Desktop 2.0 kabulü, kırıcı değişiklik, yüksek|
