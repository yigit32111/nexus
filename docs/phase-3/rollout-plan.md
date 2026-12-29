# Aşamalı yayın

Ortam örneğindeki bayraklar kapalıdır. Sunucuda NEXUS_GLOBAL_CACHE_ENABLED ve NEXUS_VERIFIED_KNOWLEDGE_ENABLED, DB politika izni ve kullanıcı seçimi birlikte gerekir. NEXUS_CACHE_STAGE değerleri disabled, internal (owner), shadow, 5, 25, 50, 100. Hesap özetiyle sabit grup seçilir. Gölge eşleşme ölçer ve normal akışı sürdürür. Ölçüm için NEXUS_CACHE_ANALYTICS_ENABLED gereklidir.

L1 için NEXUS_MEMORY_CACHE_ENABLED, L2 için NEXUS_REDIS_RESPONSE_CACHE_ENABLED ve mevcut NEXUS_RENDER_CACHE_REDIS_URL, L3 için NEXUS_SEMANTIC_CACHE_ENABLED gerekir. NEXUS_CACHE_FEEDBACK_ENABLED ve en az 32 karakterlik sunucu sırrı NEXUS_CACHE_RECEIPT_SECRET oyları etkinleştirir. İnceleme zorunluluğu kaldırılamaz.

Her adımda manuel örneklem, yanlış pozitif, P95, şikâyet, DB ve gerçek gider inceleyin. Gizlilik olayı, yanlış sayı/varlık veya maliyet artışında Acil durdur kullanın ve genel sunucu bayrağını kapatın. Aktif dağıtım yoktur.
