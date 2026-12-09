# NEXUS platform geliştirme programı

Bu çalışma LLMGateway, LiteLLM, OpenRouter, LibreChat ve Open WebUI'nin belgelenmiş özelliklerinden esinlenir. Ürünlerin kapalı kaynak algoritmalarının birebir kopyası değildir.

## Bu PR
- Yanıt bazında gerçek veya tahmini giriş/çıkış tokenleri, sağlayıcının bildirdiği model maliyeti, önbellek ve reasoning tokenleri, sunucu gecikmesi ve ilk görünür akış parçası süresi; ücretli JSON ve SSE yanıtlarında ortak ölçüm.
- Kullanıcının kendi sohbetinde yararlı/yararlı değil işaretleri; eğitim veya üçüncü tarafa iletim yok.
- Yanıt üzerinden yeni bağımsız sohbet dalı; asıl sohbet ve proje kapsamı korunur.
- Favori modeller ve favori filtresi; model erişim izinleri değişmez.
- Web kaynaklarını kopyalama ve Markdown dışa aktarmada kaynakları koruma.

Metrikler fatura kaydı değildir; harici arama ücretini kapsamaz. Önbellek tokenleri ancak sağlayıcı bildirirse görünür; bu sürüm yeni bir yanıt önbelleği kurmaz. JSON yanıtlarında ilk token süresi ölçülemez. Mevcut krediler, erişim izinleri ve sunucu tarafı limitleri değiştirilmez.

## Sonraki değerlendirme alanları
| Alan | Mevcut durum ve gereksinim |
|---|---|
| Gateway API, sanal anahtarlar ve takım bütçeleri | Yeni güvenlik ve muhasebe modeli, anahtar rotasyonu, iptal, denetim ve izolasyon gerektirir. |
| Hata toleransı ve otomatik model değişimi | Mevcut ücretsiz Auto ve cooldown korunur; ücretli fallback ayrı rezervasyon/settlement tasarımı gerektirir. |
| Önbellek | Özel sohbetlerin yanıtları ortak önbelleğe konmamalı. Kullanıcı izolasyonu, TTL, silme ve sağlayıcı maliyeti doğrulanmalı. |
| Native search ve çok aşamalı araştırma | Mevcut Tavily korunur. Ücretli araç çağrıları ayrıca kota ve maliyet hesabı gerektirir. |
| Model/prompt preset ve sürümleme | Gems ve tercihlerin üzerine ayrı sürümleme eklenebilir. |
| RAG ve kaynakları bilgi bankasına kaydetme | Erişim yetkileri, kaynak izinleri, boyut sınırları ve kaldırma politikası gerekir. |
| MCP ve ajan entegrasyonları | Araç izinleri, dış veri aktarım onayı, ağ güvenliği ve eylem onayı gerekir. |
| Görsel/ses/video üretimi | Ayrı sağlayıcı yetenekleri ve kredi maliyetleri gerekir. Mevcut sesli sohbet ile karıştırılmamalı. |
| Analitik ve kalite değerlendirmesi | Yanıt ölçümleri bu PR'da; toplu karşılaştırma, başarı oranı, p95 gecikme ve kalite testleri ayrı iş. |

## Referanslar
- https://docs.llmgateway.io/features/routing
- https://docs.llmgateway.io/features/caching
- https://docs.llmgateway.io/learn/usage-metrics
- https://docs.litellm.ai/docs/
- https://openrouter.ai/docs
- https://docs.openwebui.com/features/
- https://www.librechat.ai/docs/features/message_actions
- https://www.librechat.ai/docs/features/agents

