# 8.2.0 işletim düzeltmeleri · 30 Aralık 2026

Bu kayıt [önceki denetimi](closeout.md) tamamlar. Çıkış noktası a1efaf3. Değişiklikler yeni bir migration, ücretli çağrı, sağlayıcı anahtarı, satış açma veya sürüm değişikliği gerektirmez. Gerçek kullanıcı verileri testlerde kullanılmaz.

## Bulgular ve doğrulama

| ID | Önem | Dosya ve neden | Etki ve düzeltme | Kontrol |
|---|---|---|---|---|
| O01 | P1 | lib/ai/providers/registry.ts, adapter.ts · LLM Gateway durum yolu eskimişti | Bağlantı reddedilebiliyor veya boş HTTP 200 yeterli sayılabiliyordu. [Sağlayıcı sözleşmesindeki](https://api.llmgateway.io/openapi.json) korumalı GET /v1/key yanıt yapısı denetlenir. Etiket ve kullanım kaydedilmez. | byok.test.mjs ile sahte sunucuda geçti. Gerçek anahtar doğrulanmadı. |
| O02 | P1 | lib/ai/providers/adapter.ts, lib/ai/byok/chat.ts · son paket ve sağlayıcıya özgü sayaçlar | Eksik token kaydı riski. Groq, DeepSeek ve terminal paketler okunur. Sonraki sıfırlar önceki sayacı silemez. Bir yazma hatası, tamamlanan üretimi kesinti olarak ikinci kez kaydetmez. | byok-chat.test.mjs ve byok.test.mjs geçti. Veritabanına yazılamayan kullanım beklemede kalır. |
| O03 | P1 | lib/ai/byok/policy.ts · geçersiz tarihler ve yinelenen JSON ayrıştırması | Geçersiz fiyatla bütçeli çağrı riski. Tam kimlik ve takvim günü kontrol edilir. Tablo katalog başına bir kez oluşturulur. AdminOperations ilk sona erme tarihini ve fiyatı olmayan sağlayıcıları gösterir. | Süre, kapsam ve kapalı politika testleri geçti. |
| O04 | P1 | lib/billing/paddle-pro.ts · abonelik fiyatında alt sınır kontrolü | Beklenenden yüksek toplam kullanıcıya sunulabiliyordu. Yeni Pro ve Plus işlemlerinde toplam kuruşu kuruşuna eşleşmeli. Bölgesel geçersiz kılma, indirim ve çakışan ürün kimlikleri reddedilir. | paddle-pro.test.mjs geçti. Sağlayıcı sandbox ve vergi kabulü bekliyor. |
| O05 | P2 | lib/billing/paddle-readiness.ts · tek satış göstergesi | Ürün bazında eksik ayar bilinmiyordu. Canlı Paddle ortamında yalnız sahibin raporuna ayar adları ve üç ayrı ürün durumu eklenir. | Ticari hazırlık ve bilgi sızıntısı testleri geçti. |
| O06 | P2 | lib/cache/catalog.ts ve layers.ts · eksik kayıt ve dar soru kalıpları | Eski sürüm, bozuk alternatif ve geçersiz kalite reddedilir. Sınırlı iki dilli ülke kalıpları eklenir. Redis kilit veya yazma hatası doğrulanmış veritabanı cevabını düşürmez. | global-cache.test.mjs geçti. Bilgi havuzu onayı bağımsızdır. |
| O07 | P2 | scripts/check-operations.mjs · dağıtım, proje ve kural sapması | Ayrı salt okunur CLI üç sonucu bağımsız raporlar. | check-operations.test.mjs geçti. Mevcut dış ayarlar aşağıda. |

## Fiyat incelemesi

Milyon token başına USD, standart metin, giriş / çıkış. 29 Aralık'taki dört Groq ve DeepSeek kimliğine şu dokuz kimlik eklendi. Liste bir fatura veya kullanıcı hesabında model erişimi garantisi vermez.

| Kaynak | Kimlik | Giriş / çıkış |
|---|---|---|
| [OpenAI](https://developers.openai.com/api/docs/models/gpt-5.4-mini) | gpt-5.4-mini ve gpt-5.4-mini-2026-03-17 | 0,75 / 4,50 |
| [Anthropic](https://platform.claude.com/docs/en/about-claude/pricing) | claude-haiku-4-5-20251001 ve claude-sonnet-4-6 | 1 / 5 ve 3 / 15 |
| [Gemini](https://ai.google.dev/gemini-api/docs/pricing) | gemini-3.1-flash-lite ve gemini-3.5-flash-lite | 0,25 / 1,50 ve 0,30 / 2,50 |
| [Gemini](https://ai.google.dev/gemini-api/docs/pricing) | gemini-3.6-flash ve gemini-3.8-flash | 1,50 / 7,50 |
| [Mistral](https://docs.mistral.ai/models/mistral-small-4-0-26-03) | mistral-small-2603 | 0,15 / 0,60 |

Gemini 3.6 ve 3.8 için 1 Ocak'taki yüksek tarife esas alındı. İndirimli dönemde tahmin yüksek olabilir. Araç, bölge eki, açık önbellek yazımı, öncelikli hizmet ve özel sözleşme ücretleri bu profilin dışında. Bu tür hesaplar için işletmeci ayrı fiyat tavanı tanımlamalı. NEXUS_BYOK_RATES doluysa gömülü listeyi tümüyle değiştirir. Varsayılan tavanlar 28 Ocak 2027 saat 00.00 UTC itibarıyla geçersizdir. Fiyat yoksa bütçe sınırı olan çağrı başlamaz.

## İşletim kontrolü

GitHub CLI kurulu ve yetkili bir ortamda NEXT_PUBLIC_SUPABASE_URL değişkenini hedef projenin genel adresine ayarlayın. Node 22 ile `node scripts/check-operations.mjs` çalıştırın. Ortam proxy gerektiriyorsa `node --use-env-proxy --use-system-ca scripts/check-operations.mjs` kullanılabilir. Komut yanıt gövdelerini ve kimlik bilgilerini yazdırmaz. Üç sonuç OK olmadıkça çıkış kodu 1 olur. Kontrol dağıtım başlatmaz ve mevcut yayın kapısının yerini almaz.

- **deployment** için /healthz ve manifest üzerindeki tam commit kimliği GitHub main ile eşleşmeli. a1efaf3 üzerinde OK alındı. Kimlik doğrulama, üçüncü taraflar ve ödeme ayrıca sınanmalıdır. Render servis ayarlarında healthCheckPath için /healthz seçilmesi bekliyor.
- **rules** için [GitHub ana dal kuralları](https://github.com/yigit32111/nexus/settings/rules) eksik. Yönetim API'si 403 döndürdü. Yetkili yönetici mevcut kuralları gözden geçirip [hazır tanımı](../../.github/rulesets/main.json) içe aktarmalı. Komut durum kontrollerini, kaynak uygulamayı ve inceleme kuralını okur.
- **preview** için PROJECT_MISMATCH alındı. Supabase Preview bağlantısı Tokyo projesine ait. Proje sahibi Supabase GitHub entegrasyonunun hedefini Virginia ile eşleştirmeli, otomatik migration ayarlarını incelemeli ve eşleşmeyi yeniden kontrol etmeli. Tokyo geçmişini onarmayın veya Virginia şemasını Tokyo'ya uygulamayın. Atlanmış kontrol başarı sayılmaz.
- Sızdırılmış parola denetiminin sunucuda açılması için Supabase plan kararı, doğrulanmış bilgi havuzu için içerik sahibinin incelemesi, satışlar için ayrı test satıcısı ve vergi dahil sabit fiyat doğrulaması bekliyor. Farklı toplam dönen işlemin kimliği tarayıcıya iletilmez. Mevcut makbuz ve iade akışları korunur.

## Test kapsamı

Hedeflenen altı test dosyasında 73 test geçti. Yerel kapalı sözlük ölçümünde 1.384 sorguda 420 doğru eşleşme, 964 doğru ret, 0 yanlış eşleşme ve 0 kaçırma görüldü. Önceki dört kaçırma, genişletilen ülke kalıplarının içindeydi. Bu bir regresyon kümesidir. Bağımsız doğruluk veya canlı isabet oranı çıkarılamaz. 300 özel girişin tümü reddedildi. Gerçek embedding sağlayıcısı kullanılmadı.

Node 22.24.0 ile tam birim testi paketinde 1.526 test geçti. Atlanan test yok. Lint ve TypeScript kontrolleri geçti. Dağıtım öncesi aday commit için GitHub Actions sonuçlarını ayrıca doğrulayın.

### O08 · P2 · Geliştirme bağımlılığı

İlk PR taramasında TypeScript ESLint altındaki minimatch 11.0.13 için [GHSA-p9q2-3w37-w9wr](https://github.com/advisories/GHSA-p9q2-3w37-w9wr) bildirildi. Dosya eşleştirme sırasında aşırı CPU kullanımına yol açabilir. package-lock.json uyumlu 11.0.31 sürümüne ve iki alt paketine güncellendi. Zorlamasız düzeltme sonrası temiz kurulumda hem tüm bağımlılıkların hem çalışma zamanı paketlerinin npm denetimi sıfır bulguyla geçti. Yerel production derlemesi, tarayıcı paket sınırları ve 41 API yolunun 61 yöntemi için erişim testleri de geçti.
