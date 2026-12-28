# Savunma kontrolleri

|Sınır|Kanıt ve değerlendirme|
|---|---|
|Oturum ve yönetim|proxy.ts, utils/supabase/server ve validation getUser ile oturumu doğrular. work-access sunucu planı, permissions yönetici/sahip ayrımı. local-api-access 38 rota, 53 metot ve çapraz kaynak kontrollerini geçti. Gerçek yönetici verisi açılmadı.|
|Gizli bilgiler|check-env fixture ve check-client-boundaries 477 kaynak, 65 statik varlık geçti. requestId ve hata sınıfı ile chat hatası kaydı. Canlı ortam değişkenleri ve ham loglar okunmadı. Tüm geçmişin temiz olduğuna ilişkin garanti yok.|
|CSP, XSS, CORS, CSRF|Nonce içeren özel sayfa yanıtları, Canvas scriptsiz önizleme, request-guard JSON ve Sec-Fetch-Site kontrolü, checkout/support Origin ve MCP köken kuralları. Her yerel yük turunda 16 ayrı nonce.|
|Dosya ve ağ|use-file-input seçim, chat-attachments sunucu sınırları, private image UUID ve no-store. OpenRouter sabit taban doğrulaması ve redirect:error. Tüm üçüncü taraf kaynaklar için SSRF garantisi çıkarılamaz.|
|Kaynak sınırları|Dağıtık ve yerel hız kapıları. Zorunlu gate kullanılamazsa chat 503. D01 ile cache okuyucusu bekleyen okumayı iptal eder, geçersiz sınır ve büyük Content-Length reddedilir. Geçersiz UTF-8, JSON, boyut ve iptal testleri geçti.|
|Model yetkisi|request-history istemci system/tool rolünü reddeder. Kaynak metni yetki vermez. Agent, karşılaştırma ve araç kullanımı bağımsız onay ve sunucu yetkisine tabidir. Prompt injection direnci için gerçek sağlayıcı değerlendirmesi yapılmadı.|
|Sandbox|Python endpoint Work, CSP, iframe ve Pyodide worker. QuickJS ayrı worker. Tarayıcı yalıtımı ve süre sınırı korunmalı. CDN erişimi ve tüm cihazlarda bellek davranışı doğrulanmadı.|
|Bağımlılıklar|npm audit tam ve omit-dev moderate taramalarında 0 bildirim. ESLint 9.39.2, crypto-js ve jpeg-exif kullanım ömrü uyarıları devam ediyor. Otomatik force yükseltmesi yapılmadı.|

Kullanıcı hesaplarıyla deneme, saldırı trafiği, gizli anahtar okuma veya ödeme yapılmadı. Dağıtım kapısı ve DB yetkileri değiştirilmedi.
