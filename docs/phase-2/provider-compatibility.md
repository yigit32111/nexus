# Sağlayıcı uyumluluğu

Resmi kaynak taraması ve fixture sonuçları ayrı tutuldu. B Bearer, A x-api-key ve anthropic-version, G x-goog-api-key. C Chat Completions SSE, M Messages SSE. U OpenAI usage biçimi, A Anthropic usage biçimi. Her satırda metin desteği hedeflenir. Görsel, reasoning ve araç sütunları bu BYOK yolunun sunduğu özelliklerdir. Sağlayıcının bütün ürünlerini tanımlamaz. “—” uygulanmadı. R işletmeci tarafından tanımlanabilen fiyat üst sınırı. Doğrulama için ücretli deneme gönderilmedi.

|Resmi belge|Auth|Katalog / doğrulama|Akış|Vision|Reasoning|Tool|Token|Fiyat|Mock|Canlı|
|---|---|---|---|---|---|---|---|---|---|---|
|[OpenAI](https://developers.openai.com/api/reference/resources/models/methods/list)|B|/v1/models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[Anthropic](https://platform.claude.com/docs/en/api/models/list)|A|/v1/models|M|—|—|—|A|R|PASS|UNVERIFIED|
|[Gemini](https://ai.google.dev/gemini-api/docs/openai)|G / B|/v1beta/models, OpenAI uyumlu chat|C|—|—|—|U|R|PASS|UNVERIFIED|
|[OpenRouter](https://openrouter.ai/docs/quickstart)|B|/api/v1/key ve models/user|C|—|—|—|U|katalog + R|PASS|UNVERIFIED|
|[LLM Gateway](https://docs.llmgateway.io/v1_models)|B|/v1/credits ve models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[Groq](https://console.groq.com/docs/api-reference)|B|/openai/v1/models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[DeepSeek](https://api-docs.deepseek.com/api/list-models/)|B|/models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[Mistral](https://docs.mistral.ai/inference/conversations/chat-completion)|B|/v1/models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[xAI](https://docs.x.ai/developers/rest-api-reference/inference/chat)|B|/v1/models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[Together](https://docs.together.ai/reference/models-1)|B|/v1/models|C|—|—|—|U|R|PASS|UNVERIFIED|
|[Fireworks](https://docs.fireworks.ai/api-reference/list-models)|B|/inference/v1/models aday|C|—|—|—|U|R|PASS|UNVERIFIED|
|[Cohere](https://docs.cohere.com/v2/docs/compatibility-api)|B|/v1/models?endpoint=chat|C|—|—|—|U|R|PASS|UNVERIFIED|

Fireworks belgesinde yönetim kataloğu /v1/accounts/{account_id}/models şeklinde. Inference uyumluluk kataloğu henüz doğrulanmadı, kapalı tutun. Diğer sağlayıcılarda da gerçek kullanıcı projeleri, stream_options, 429 penceresi, alternatif model türleri, veri saklama koşulları ve hesap ücretleri doğrulanmadı. Üretim öncesi her sağlayıcının bölge, veri kullanımı, üçüncü taraf anahtar saklama izni ve geçerli sözleşmesi incelenmelidir. Katalogdaki bağlam bilgisi yalnız varsa gösterilir. Sabit evrensel fiyat veya bakiye varsayılmadı.
