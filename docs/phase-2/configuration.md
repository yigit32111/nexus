# Yapılandırma

Başlangıçta .env.example içindeki tüm NEXUS_BYOK_*_ENABLED ve NEXUS_BYOK_ENABLED false. Public env kullanmayın. Standart Supabase SSR ve service-role, NEXT_PUBLIC_APP_URL ile uygulamanın güvenilir HTTPS origin'i ve güvenli sunucu secret deposu gerekir.

|Değişken|Anlam|
|---|---|
|NEXUS_BYOK_KEY_VERSION|v1 gibi aktif sürüm adı|
|NEXUS_BYOK_KEYRING|JSON nesnesi. Her sürüm değeri bağımsız, güvenli üretilmiş 32 baytlık anahtarın 64 hex karakteri. DB dışında saklayın.|
|NEXUS_BYOK_ENABLED|Genel sunucu izni|
|NEXUS_BYOK_{PROVIDER}_ENABLED|OPENAI, ANTHROPIC, GEMINI, OPENROUTER, LLMGATEWAY, GROQ, DEEPSEEK, MISTRAL, XAI, TOGETHER, FIREWORKS, COHERE için ayrı izin|
|NEXUS_BYOK_MAX_CONNECTIONS|Varsayılan 12. Sağlayıcı başına bir.|
|NEXUS_BYOK_RATES|Sunucuda JSON. provider/model kimliğini input, output ve expires alanlarına bağlar. Birim USD/milyon. ISO bitiş tarihi geçmiş veya veri yoksa katı limitli çağrı reddedilir.|
|NEXUS_BYOK_CUSTOM_ENDPOINTS_ENABLED|Ayrılmış bayrak. Özel hedef henüz desteklenmez, true olsa da keyfi URL kabul edilmez.|

İzole ortamda migration, yetki ve silme testlerini tamamlayın. Sadece doğrulanan sağlayıcıları açın. Owner paneli ortam iznini daraltabilir. Yeni bağlantıyı kapatmak mevcut çağrıları durdurmaz. Üretimde etkinleştirilmedi.
