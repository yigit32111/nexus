# HTTP sözleşmesi

/api/byok/[...path] içinde merkezi işleyici. Her çağrıda oturum çerezi ve oturumla eşleşen X-Nexus-Chat-Account gereklidir. Yazma için yapılandırılmış Origin ve JSON gerekir. DELETE gövdesizdir. POST/PATCH/PUT 4096 bayt, 5 saniye. Yönetim işlemleri hesap ve süreç başına dakikada 60, doğrulama 8. Yanıtlar private, no-store. JSON sonuçlarında accountId, hata durumunda güvenli code bulunabilir. 401 oturum, 403 izin, 409 eski hesap, 429 hız sınırı. Kullanıcı kimliği ve maliyet gövdeden kabul edilmez.

|Yöntem ve yol (/api/byok altında)|İşlem|
|---|---|
|GET /providers|Kayıtlı ve izinli kimlikler, accepting|
|GET /connections|Güvenli metadata, last_four, durum, model listesi, limit|
|POST /connections|provider, key, label. Başarıda id ve count|
|PATCH /connections/{id}|enabled boolean|
|DELETE /connections/{id}|Bağlantı ve zarfı sil. Genel bayrak kapalıyken de kullanılabilir|
|POST /connections/{id}/test veya /refresh|Boş JSON. Korumalı model keşfi ve katalog güncellemesi|
|POST /connections/{id}/rotate|Yeni key ve isteğe bağlı label. Doğrulamadan değişmez|
|GET /models|Aktif ve doğrulanmış kişisel modeller|
|GET /usage|from ve to YYYY-MM-DD, en çok 93 gün. UTC, ay başından bugüne varsayılan|
|GET /budget|Kapsamlı bağlantıların bütçe metadata'sı|
|PUT /budget|connection UUID, budget içinde daily, monthly, perRequest (mikro-USD tam sayı veya null), threshold, paused|
|GET /preferences, PUT /preferences|model değeri kişisel birleşik kimlik veya auto|
|GET /admin|Yalnız owner. Kişisel içeriksiz özet ve bayraklar. Faz 5 ile sunucunun izin verdiği permitted listesi|
|PUT /admin|Yalnız owner. enabled, accepting, disabled (sağlayıcı adları dizisi). Faz 5 ile expected alanında son okunan flags nesnesi zorunlu, değişmişse 409|

POST /api/chat için normal akış değişmez. Kişisel gövde funding=personal_api, model=byok/provider/UUID/model, recipient=provider, personalRequestId=UUID, consent=latest veya history, messages, stream ve language içerir. Ek, araç ve memory kabul edilmez. Aynı UUID'yi otomatik tekrar göndermeyin. SSE olayları response_model, content, usage, completion_status ve [DONE]. Kesintide error. Bilinmeyen kullanım alanları boş bırakılır.
