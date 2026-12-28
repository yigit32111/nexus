# Sağlayıcı adaptörleri

[Uyum matrisi](provider-compatibility.md). lib/ai/providers/registry.ts sabit HTTPS köklerini ve başlıkları seçer. adapter.ts factory her istek için ayrı sinyal, yetki ve protokol fonksiyonları döndürür. Tek ortak OpenAI uyumlu taşıma ve Anthropic Messages olay çözümü kullanılır. Sunucuya özel modül kişisel Chat kolunda dinamik yüklenir. 12 kopya istemci paketi yoktur.

validateConnection yalnız metaveri GET istekleri kullanır. OpenRouter key kontrolü, LLM Gateway credits HTTP durum kontrolü ve diğer sağlayıcılarda korumalı katalog aranır. Krediler cevabının içeriği okunmaz. Anonim katalog başarılıysa doğrulama reddedilir. Google anonim 400 de kabul edilebilir, ardından gerçek anahtarlı katalog gerekir. Bu yaklaşım sağlayıcının hata semantiği değişirse geçerli anahtarları reddedebilir. Katalog erişimi tüm modellerde çıkarım izni anlamına gelmez.

listModels ilk yanıtı 8 MiB ve 200 adayla sınırlar. getModelCapabilities alandaki bağlam ve destek ipuçlarını taşır. Ödeme yetkisi çıkarsanmaz. Eksik özellikler gizlenir. createCompletion ve createStreamingCompletion 1024 çıktı sınırını uygular. normalizeResponse metin, uzunluk ve akış sonunu, normalizeUsage girdi, çıktı, önbellek ve varsa cost alanını dönüştürür. estimateCost mikro-USD hesaplar. normalizeError ham gövdeyi gizler. cancelRequest AbortController kullanır. Katalog isteği 12 sn ve üretim 120 sn ile sınırlıdır, otomatik tekrar yoktur. 401/402/403/404/429/5xx ayrılır. Sağlayıcıya özgü tüm hata alt kodları doğrulanmadı.

Ek sağlayıcı için types isimleri, registry, gerekirse dönüştürücü, SQL sağlayıcı listesi, ayar bağlantısı, sunucu bayrağı ve sahte adaptör testleri birlikte güncellenir. Kullanıcı tanımlı adres kabul edilmez.
