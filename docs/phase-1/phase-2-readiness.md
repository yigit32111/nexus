# BYOK için karar

Mevcut provider-request ve access ayrımı uygun. Otomatik geçiş önerilmiyor. Aşağıdaki konular karara bağlanmalı.

1. Anahtarın nerede tutulacağı, KMS, rotasyon, silme, yedek saklama ve kullanıcı onayı. Düz metin anahtar istemci depolarında, loglarda veya service-role yanıtlarında olmamalı.
2. Hesap ve sağlayıcı başına referans, RLS ve sahiplik. API sadece maskeli durum döndürmeli. Hesap değişimi, iptal ve anahtar iptali birlikte test edilmeli.
3. Sunucu requestId başına ücret sahibini sabitlemeli. BYOK başarısızlığından platform kredisine sessiz geçiş olmamalı. Planner, araştırma, fallback, ek ve iade yolları için aynı sözleşme gerekli.
4. Cache alanlarını hesap, kimlik kaynağı ve politika sürümüyle ayırın. Sentetik sağlayıcı ve geçici DB ile eşzamanlılık, log redaksiyonu, yetki ve arıza testlerini CI'a ekleyin.
5. Virginia geri yükleme provası, zorunlu PR kontrolleri, çalışan staging ve test anahtarı akışı doğrulandıktan sonra ayrı kullanıcı kararı alın.

[Diğer fazlar](../../ROADMAP.md). Bu fazda anahtar işleme veya paylaşım eklenmedi.
