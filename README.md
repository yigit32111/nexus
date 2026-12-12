# NEXUS AI 7.0 RC.3

![Version](https://img.shields.io/badge/version-7.0.0--rc.3-6366f1) ![Next.js](https://img.shields.io/badge/Next.js-16-black) ![TypeScript](https://img.shields.io/badge/TypeScript-5-blue) ![Supabase](https://img.shields.io/badge/database-Supabase-3ecf8e) ![OpenRouter](https://img.shields.io/badge/AI-OpenRouter-purple) [![Release CI](https://github.com/yigit32111/nexus/actions/workflows/alpha-ci.yml/badge.svg)](https://github.com/yigit32111/nexus/actions)

NEXUS, Türkçe sohbet, kaynaklı araştırma, kişisel hafıza, belge üretimi ve sesli konuşmayı aynı hesapta birleştiren AI çalışma alanıdır.

**[NEXUS'u aç](https://nexus-ifn5.onrender.com/)** · [Değişiklikler ve testler](https://github.com/yigit32111/nexus/actions) · [Üyelik ve bütçe](docs/billing.md)

## 7.0.0-rc.3 · Core Optimization

Geliştirme adayı. Oturum, sohbet geçmişi ve araştırma akışı ayrıldı. Ücretsiz Auto için son fiyat denetimi, yerel Türkçe niyet çözümleme, kaynak karşılaştırma, hafıza ve belge sıralaması eklendi. Karşılaştırma için yerel olarak `node scripts/rc3-local-bench.mjs` çalıştırılabilir. Canlı sağlayıcı ölçümü içermez.

## 7.0.0-rc.2

This candidate integrates #389 through #404, including free-model recovery, shared cooldowns, account isolation, billing reconciliation and source attribution.

## 7.0.0-rc.1 — Release candidate

Integrated Research/Link Reader, Knowledge, Memory, Intelligence, Live, performance and product FAQ improvements. RC is a prerelease candidate, not Stable certification. Paid access, quotas and feature flags are unchanged. Remote PDF link parsing remains experimental; actual availability depends on configuration. See [candidate gates](docs/7.0.0-rc.1.md) and [release readiness](docs/7.0-release-readiness.md).

## 6.5.0 — Personal Control Panel

Authenticated `/dashboard` provides account usage, activity records, model filters, usage charts, analytics and credit balance where configured. Records are bounded to the newest 1,000 from the past 30 days; incomplete data and unknown costs are marked. Usage records are not all requests or a billing ledger. API key issuance, BYOK, organizations, project tenancy, saved prompts, payment execution and agent management remain future work. Existing workspace and Gems remain available. No new schema or paid permissions.

## 6.4.0 — Scoped Developer Admin (preview)

The site owner may grant the existing pinned OAuth developer identity 15 minutes or 24 hours of revocable access. The protected MCP additionally exposes aggregate request limits, daily usage-record count, billing configuration and embedding cooldown, without user records, secrets or raw logs. The existing owner grant and benchmark quota/lease are still enforced. Owner-session and exact-origin checks protect grant changes. Revoke the grant before rotating the configured OAuth identity.

The sensitive-action preview accepts only a fixed action, an exact non-admin target UUID where applicable, and a bounded proposed credit delta. It does not verify the target's existence, create an approval record, change credits, alter billing or delete users. No destructive or financial executor is exposed. Those operations require separately designed and tested owner-approval, ledger and retention workflows.

## 6.3.3 — Embedding rate-limit recovery

Preserve the exact free embedding model, 1024-dimensional vector profile and explicit zero-cost response verification. Enable same-model provider failover through OpenRouter with the zero price ceiling; never rotate keys or bypass quotas. On HTTP 429, read allowlisted limit-source metadata and Retry-After/reset headers and block subsequent embedding requests within the current server process until cooldown expires. Retrieval falls back to lexical search. Unknown causes use a conservative 60-second cooldown; explicit daily limits without reset metadata use 24 hours. No automatic retry loop. Cooldown is process-local, not a distributed quota ledger, and does not survive restarts. Actual upstream availability still depends on provider/account quota.

## 6.3.2 — WorkOS AuthKit compatibility

For an isolated managed AuthKit environment, enable CIMD in Connect → Configuration and register `https://nexus-ifn5.onrender.com/api/developer-mcp` as a Resource Indicator. Set it as the default for CIMD clients. The WorkOS verifier pins the exact AuthKit domain, owner user ID, stable ChatGPT CIMD client ID `https://chatgpt.com/oauth/client.json`, API audience, consent ID, token ID, signature and expiry. It rejects machine, agent and exchanged tokens. The standard `openid` scope is used only for identity: test execution still requires the owner-only, revocable 15-minute database grant and bounded quota. No WorkOS API key is necessary. Set server-side environment variables `NEXUS_DEV_OAUTH_MODE=workos`, `NEXUS_DEV_WORKOS_DOMAIN` (bare managed AuthKit domain), `NEXUS_DEV_WORKOS_SUBJECT` (exact WorkOS user ID), and `NEXUS_DEVELOPER_MCP_ENABLED=true` after setup. Leave existing Supabase login unchanged. The Auth0 and introspection modes are retained for rollback, but only the selected issuer can authenticate. Live interoperability needs testing.

## 6.3.1 — Auth0 compatibility

An optional Auth0 RS256 JWT validation mode for the protected MCP resource. Pin a dedicated Auth0 tenant domain, client ID and exact owner subject. Verify the signature against the tenant JWKS, issuer, exclusive API audience, client identity, scope and short expiry (maximum one hour). Existing introspection mode remains available. Set server-only Render variables `NEXUS_DEV_OAUTH_MODE=auth0`, `NEXUS_DEV_AUTH0_DOMAIN`, `NEXUS_DEV_OAUTH_CLIENT_ID`, `NEXUS_DEV_OAUTH_SUBJECT` and enable `NEXUS_DEVELOPER_MCP_ENABLED=true` only after the API and owner identity are configured. No client secret is required for this public-client PKCE configuration. Auth0 must issue an RS256 access token with the exact MCP resource audience and the scope `nexus:diagnostics`; enable the resource-parameter compatibility profile if required. Configure short API token expiry (e.g. 900 seconds), no extra audiences and no OpenID scopes. Owner approval and database quotas remain unchanged. Signed fixture tests do not establish live OAuth interoperability.

## 6.3 — Developer Access Engine

The separate protected MCP resource `https://nexus-ifn5.onrender.com/api/developer-mcp` is disabled by default. The existing public MCP endpoint remains synthetic/read-only. The protected endpoint supports only two fixed tools: grant status and the fictional live embedding benchmark; no terminal, user data, arbitrary SQL, payment or deployment actions. An existing OAuth 2.1 provider must implement discovery, PKCE and authenticated RFC 7662 introspection; configure a dedicated resource/audience matching the protected URL, scope `nexus:diagnostics`, a pinned OAuth client and a dedicated owner subject. Do not issue or share Supabase service credentials or use ordinary Supabase login tokens for this resource. Configure these server-only Render variables through the dashboard (never commit secrets):

- NEXUS_DEV_OAUTH_ISSUER
- NEXUS_DEV_OAUTH_INTROSPECTION_URL (same HTTPS origin)
- NEXUS_DEV_OAUTH_INTROSPECTION_ID
- NEXUS_DEV_OAUTH_INTROSPECTION_SECRET
- NEXUS_DEV_OAUTH_CLIENT_ID
- NEXUS_DEV_OAUTH_SUBJECT
- NEXUS_DEVELOPER_MCP_ENABLED=true (only after the provider is configured and tested)

Introspection must return active, issuer, exclusive audience, client_id, sub, scope and exp; maximum remaining lifetime one hour. No OAuth authorization server is implemented here; provider setup and actual client authorization still need to be completed. Use a separate provider/resource, not existing Supabase user access tokens. Admin Center → Developer Access Engine grants a 15-minute window, revocable for subsequent provider reservations. A durable database lease limits concurrent starts and enforces a 60-second cooldown; an already dispatched request cannot be undone. [SQL setup](supabase/setup/developer-access-v1.sql). Fixed zero-cost checks and quota reservations remain mandatory.

## 6.2.1 — Benchmark recovery

Live benchmark failures show a sanitized phase, HTTP status and request count. Explicit batch-format rejection (400/413/422) permits bounded singleton fallback; no retry for authentication, payment, rate limiting, server errors or embedding validation failures. At most 12 individually reserved zero-cost embedding requests per run, 30-second deadline. The owner UI displays cooldown. Live provider behavior still needs verification.

## 6.2 — Developer Control Engine

- MCP endpoint: `https://nexus-ifn5.onrender.com/api/mcp`. Stateless JSON-RPC tools for public, fixed synthetic diagnostics only. No arbitrary commands, model calls, accounts, database reads, or credentials. Disable with `NEXUS_MCP_ENABLED=false`.
- Site owner: Admin Center → Geliştirici tanısı runs a fixed 4-document/6-query real free embedding benchmark, with normally two quota reservations and two embedding calls, at most 12 after explicit batch rejection. No user documents, DB writes, raw vectors or API keys in results. Tests local ranking, not the database RPC.
- Optional explicit publication: synthetic benchmark scores may be shared publicly for ten minutes through the read-only `get_latest_live_benchmark` tool. Reports are process-local and may disappear after a restart; no cross-replica guarantee. The owner may revoke publication.
- Connect via ChatGPT web Plugins → Add custom MCP server, if supported by the account, use the HTTPS endpoint and No authentication for these public tools. This does not grant owner rights. Direct authenticated live calls require a separate OAuth integration and consent; not enabled in this release.

## 6.1.3 — Knowledge Engine Passage Retrieval

Cümle ve satır sınırlarını koruyan en fazla 500 karakterlik pasajlar, uzun metinlerde 100 karakter örtüşme ile ayrı ayrı indekslenir. Her sorguda en fazla 120 yetkili pasaj değerlendirilir; eksik veya değişmiş en fazla 8 pasaj kademeli indekslenir. V4 içerik hash'i belge sürümü, pasaj ve embedding profilini bağlar. Eski V3 indeksleri okunmaz veya silinmez. Yeni şema: [gem-passages-v4.sql](supabase/setup/gem-passages-v4.sql).

Vektör sıralaması mevcut kapsamda tam kosinüs mesafesiyle yapılır. Güçlü eşik 0,45; kelime desteğiyle 0,30; en iyi zayıf aday için deneysel 0,22 alt sınırı ve farklı belgeler arasında 0,04 fark koşulu kullanılır. Bu değerler sınırlı ilk ölçümlere dayalıdır; gerçek sağlayıcı ile genel doğruluk henüz doğrulanmamıştır. Vektör/kelime sonuçları birleştirilir, kaynak bağlamı korunur, ücret ve izin denetimleri değişmez.

## 6.1.2 — Semantic Retrieval Diagnostics

Vektör sorgusu sonucunda ham satır sayısı, yetkili ve güncel kayıtların filtre öncesi kosinüs benzerliği, kabul eşiği ve kapsam/sürüm/geçersiz değer/düşük skor nedeniyle elenen satır sayıları gösterilir. Mevcut 0,45 eşik korunur; ölçüm olmadan kalibrasyon yapılmaz. Veritabanı RPC izin düzeltmesi kurulum SQL dosyasında kayıtlıdır.

## 6.1.1 — Embedding Compatibility

Nemotron 3.5 Embed 1B için 1024 ve 2048 boyutlu yanıtları destekleyen, 2048 boyutu ilk 1024 koordinata indiren uyumluluk katmanı. Mevcut pgvector boyutu ve ücretsiz kullanım kontrolleri korunur. Model, veri biçimi, boyut ve değer hataları ayrı raporlanır.

## 6.1 — Knowledge Engine 4.0 Diagnostics

GEM sohbetlerinde Yanıt istatistikleri altında gerçekten seçilen kelime/vektör/hibrit arama biçimi, vektörün yanıt bağlamına katkısı, geri dönüş nedeni, taranan belge parçaları, eşleşmeler, güncel ve yeni indeks kayıtları, en yüksek kabul edilen kosinüs benzerliği ve ölçülen aşama süreleri görünür. Benzerlik doğruluk yüzdesi değildir; indeks kaydı da sağlayıcının bu yanıtı gerçekten kullandığını kanıtlamaz.

Anlamsal arama varsayılan olarak kapalı kalır. Ayarlardaki GEM anlamsal arama izni, sunucu yapılandırması ve mevcut ücretsiz model/kota doğrulaması zorunludur. Telemetri yeni sağlayıcı/veritabanı çağrısı veya şema değişikliği eklemez; soru metni, belge içeriği, kimlik ve API anahtarları ölçümlerde tutulmaz. Eski sohbetlerde bulunmayan ölçümler uydurulmaz.

## 6.0 — Unified Intelligence

Road to 6.0 development checkpoints (not separately deployed releases): [5.5](https://github.com/yigit32111/nexus/tree/milestone/5.5), [5.6](https://github.com/yigit32111/nexus/tree/milestone/5.6), [5.7](https://github.com/yigit32111/nexus/tree/milestone/5.7), [5.8](https://github.com/yigit32111/nexus/tree/milestone/5.8), [5.9](https://github.com/yigit32111/nexus/tree/milestone/5.9).

| Checkpoint | Changes |
| --- | --- |
| 5.5 Performance & Reliability | Planner catalog/health timings, restore original attempt timings on failed retry, stream final metrics before persistent health I/O, preserve original response when retry cannot run. |
| 5.6 Research Intelligence | Explicit/fresh research intent cannot be vetoed by a planner; relevant passage coverage and better duplicate evidence across search passes. |
| 5.7 Memory & Knowledge | Preserve source filenames in local retrieval, deduplicate repeated history content within project boundaries, reject invalid embeddings. |
| 5.8 Advanced Workspace | Cancel comparison/agent requests, refuse incomplete output, explicit artifact format limits, public Canvas sharing confirmation. |
| 5.9 Production Reliability | Bounded JSON body read time, request cancellation, declared length validation. |
| 6.0 Unified Intelligence | Integrate changes, synchronize version labels and run final release gates. |

No new dependencies, model providers, paid inference permissions, database migrations or quota exemptions. Timings and evidence coverage are diagnostic, not proof of speed or factual accuracy. External embedding and payment integrations still require configuration and real-provider testing.

## 5.4 — Intelligence & Answer Quality

- Latency Intelligence: yanıt istatistiklerinde planlayıcı yönlendirmesi, bağlam, katalog, sağlık, araştırma, kaynak hazırlama, yanıt yönlendirmesi ve sağlayıcı başlık/ilk metin/gövde süreleri. Alt aşamalar örtüşebilir; toplanmaz. Önbellek yanıtında sağlayıcı süresi yoktur.
- Planner Reliability: planlayıcının küçük çıktı bütçesine uygun bağlam payı; katalog, bekleme sınırı ve uygun model bulunamaması ayrımı. Ücretsiz model, kota ve fiyat güvenliği değişmez.
- Adaptive Search: sınırlı temel eğitim tanımları için yerel karar yolu; açık araştırma, güncellik ve manuel web tercihleri korunur.
- Source Quality: güncel olmayan genel aramalarda konu eşleşmesi sıralamaya eklenir, düşük kanıtlı ilgisiz başlıklar geri plana alınır. Kaynaklar otomatik olarak doğrulanmış sayılmaz.
- Answer Quality: ilgisiz haberleri eklememe, çelişkili sayıları kapsam/tarih/kaynak ile değerlendirme talimatları.
- Gerçek hız veya doğruluk artışı canlı karşılaştırmalı ölçüm olmadan garanti edilmez.

## 5.3 yenilikleri

| Motor | Çalışma biçimi |
| --- | --- |
| Automatic Intelligence Engine 2.0 | Uygun isteklerde ayrı bir ücretsiz model çağrısıyla araştırma, düşünme profili, görev planı ve önbellek kararı üretir. Başarısızlıkta mevcut kural tabanlı motor kullanılır. |
| Cache Engine 2.0 | Kullanıcıya özel, kısa ömürlü yanıt ve başarılı AI karar önbelleği. Uygun, bağımsız Türkçe tanım sorularında eşdeğer ifade desteği. Genel amaçlı embedding tabanlı yanıt önbelleği değildir. |
| Knowledge Engine 3.0 | GEM belgeleri için pgvector 1.024 boyutlu kalıcı vektörler, HNSW indeksi, içerik sürümü kontrolü ve hibrit sıralama altyapısı. Haricî embedding varsayılan kapalıdır; yerel kelime araması çalışmaya devam eder. |
| Performance Engine | Bağımsız katalog/sağlık ve belge/proje/geçmiş sorgularını paralel yürütür. Uygun önbellek isabetleri model çağrılarını azaltır. Gerçek hız kazanımı iş yüküne bağlıdır. |
| Persistent Model Analytics | Model gecikmesi, başarısı ve hata oranları yerel ve kalıcı sağlık ölçümlerinden yararlanır. |
| Agent Engine | En fazla dört aşamalı, kullanıcı onaylı görev zinciri; durdurma, devam etme ve tamamlanan çıktıları aktarma. |

Teknik ayrıntılar: [AI karar motoru](docs/model-driven-intelligence-v2.md) · [Cache, Knowledge ve Performance](docs/cache-knowledge-performance-v3.md) · [Smart Context](docs/5.1-smart-context.md) · [Cost Intelligence](docs/5.1-cost-intelligence.md).

## Özellikler

| Alan | Özellikler |
| --- | --- |
| Sohbet | Akış hâlinde cevap, Markdown, kod blokları, düşünme içeriği (desteklendiğinde), kopyalama, düzenleme, yeniden üretme, kısa/ayrıntılı/basit cevap, sohbet dalları. |
| Model seçimi | NEXUS Auto, manuel seçim, Hızlı/Dengeli/Derin analiz, Multi-AI. Auto doğrulanmış ücretsiz modelleri kullanır ve ücretli modele otomatik geçmez. Katalog en fazla 100 ücretsiz ve 100 ücretli modeli listeler; gerçek sayı sağlayıcıya bağlıdır. |
| Web araştırması | Otomatik veya elle araştırma, ilgili kaynak pasajları, kaynak paneli, sınırlı çok aşamalı araştırma ve kaynak önbelleği. Tavily veya Brave yapılandırılabilir; alternatif indeksler kullanılabilir. Native Web Search ayrı yapılandırma gerektirir. |
| Kişisel çalışma alanı | Projeler, Gems, Memory 4.0, Smart Context, isteğe bağlı geçmiş hatırlama, sohbet araması/sabitleme/arşivleme. |
| Dosya ve görsel | PDF/TXT okuma, PNG/JPG/WebP analizinde uyumlu görsel modeli, dosya referansları. |
| Üretim | Artifacts 2.0 (PDF, DOCX, XLSX, PPTX, ZIP, CSV, MD, TXT), Canvas önizleme, grafik ve hesaplayıcı kartları, sınırlı tarayıcı içi Code Lab. |
| Akademik araştırma | Deep Research 2.0, Wikipedia ve Crossref kayıtlarıyla araştırma; akademik tam metin erişimi garanti edilmez. |
| Ses ve mobil | Voice 2.0, tarayıcı ses tanıma/okuma, PWA, mobil arayüz. |
| Hesap | Supabase Auth, kullanıcıya özel bulut eşitlemesi, JSON yedek ve Markdown dışa aktarma, tema/ton/üslup ayarları. |
| Yönetim | Admin Center 3.0, kullanım kayıtları, günlük kotalar, kredi/bütçe kontrolü, Cost Intelligence önizlemesi. |

## İstek akışı

```mermaid
flowchart TD
 A[Kullanıcı mesajı] --> B[Oturum ve izin kontrolleri]
 B --> C[AI karar motoru]
 C --> D[Bağlam ve gerekiyorsa araştırma]
 D --> E[Model Router ve bütçe kontrolü]
 E --> F{Uygun yanıt önbelleği}
 F -->|İsabet| H[Yanıt]
 F -->|Yok| G[OpenRouter model çağrısı]
 G --> H
 H --> I[Kaynaklar ve kullanım istatistikleri]
```

İstek kapsamına göre AI planlayıcı atlanabilir veya önbellekten kullanılabilir. Hafıza ve belge erişimleri yetkilendirilmiş kapsamla sınırlıdır. Model maliyeti göstergesi haricî arama ücretlerini kapsamaz.

## Kurulum

Next.js 16, React, TypeScript, Supabase/PostgreSQL ve OpenRouter. CI Node.js 22 kullanır.

```sh
npm ci
npm run dev
```

Tarayıcıda http://localhost:3000 adresini aç. Üretimde `npm run build` ve `npm run start` kullanılır. Render sunucu ortamı değişkenlerini ayrı yönetir.

Supabase e-posta/parola oturumu, temel sohbet/ayar tabloları ve RLS politikaları gerekir. [Geçiş dosyalarını](supabase/migrations) ve [kurulum SQL'lerini](supabase/setup) mevcut veritabanı geçmişine göre uygula; mevcut geçişleri körlemesine tekrar çalıştırma.

| Ortam değişkeni | Amaç |
| --- | --- |
| NEXT_PUBLIC_SUPABASE_URL | Supabase adresi |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Tarayıcıda kullanılabilen yayımlanabilir anahtar (eski ANON_KEY desteklenir) |
| SUPABASE_SECRET_KEY | Yalnız sunucu tarafı yetkili veri ve kota işlemleri (eski SERVICE_ROLE_KEY desteklenir) |
| OPENROUTER_API_KEY | Sunucu AI anahtarı (AI_API_KEY alternatifidir) |
| AI_BASE_URL / AI_MODEL | Sağlayıcı adresi ve varsayılan model tercihi |
| TAVILY_API_KEY / NEXUS_TAVILY_ENABLED | İsteğe bağlı Tavily web araştırması |
| BRAVE_SEARCH_API_KEY | Alternatif web araştırma sağlayıcısı |
| NEXUS_NATIVE_SEARCH_KEY / NEXUS_NATIVE_SEARCH_MODEL | Ayrı bütçeli, isteğe bağlı native arama |
| NEXUS_EMBEDDING_KEY / NEXUS_SEMANTIC_EMBEDDINGS | İsteğe bağlı kalıcı vektör araması; varsayılan kapalı |
| NEXUS_ADMIN_USER_ID / NEXUS_ADDITIONAL_ADMIN_USER_IDS | Yönetici UUID'leri |
| NEXT_PUBLIC_APP_URL | Dışarıdan erişilen uygulama adresi |

Embedding'i etkinleştirmeden önce ayrı anahtara sağlayıcı tarafında bütçe sınırı koy, sentetik veriyle gerçek model/vektör boyutu ve fiyatı doğrula. Kullanıcının GEM embedding işleme izni de gereklidir. [Vektör şeması](supabase/setup/gem-vectors-v3.sql).

## Güvenlik ve kullanım sınırları

- Sunucu anahtarlarını GitHub'a veya istemci koduna koyma.
- Hesap ve proje verileri yetkilendirme ve RLS ile sınırlandırılır; vektör tablosu ve arama RPC'si yalnız yetkili sunucu rolüne açıktır.
- Arama kaynakları ve belgeler talimat değil referans verisidir. Kaynaklar kesin doğruluk garantisi değildir; önemli iddiaları doğrula.
- Ücretsiz yönlendirme, istek kotaları ve kredi/bütçe kontrolleri korunur. Haricî arama ve embedding sağlayıcılarının ücretleri ayrı olabilir.
- Ses tanıma ve mobil PWA cihaz/tarayıcı desteğine bağlıdır.

## Testler

```sh
npm test
npm run lint
npm run build
npm audit --omit=dev --audit-level=moderate
```

GitHub Actions birim testleri, derleme, bağımlılık denetimi, anonim üretim smoke testi ve masaüstü/mobil tarayıcı senaryolarını çalıştırır. Gerçek kullanıcı oturumu, model sağlayıcısı ve cihaz mikrofonu ayrıca test edilmelidir.

## Sürüm geçmişi

- **6.3.2** — WorkOS AuthKit ve CIMD desteği.
- **6.3.1** — Auth0 RS256 erişim tokeni doğrulaması ve JWKS imza testleri.
- **6.3.0** — Ayrı OAuth kaynak sunucusu, süreli ve iptal edilebilir test yetkisi.
- **6.2.1** — Sağlayıcı hata teşhisi, kontrollü tekli embedding kurtarma ve sayaç.
- **6.2.0** — Sınırlı MCP tanı araçları ve site sahibine özel gerçek embedding benchmark.
- **6.1.3** — Pasaj bazlı V4 kalıcı vektörler ve çok katmanlı eşleşme kuralları.
- **6.1.2** — Filtre öncesi vektör teşhisi ve elenme nedenleri.
- **6.1.1** — Embedding boyut uyumluluğu ve ayrıntılı hata teşhisi.
- **6.1.0** — Knowledge Engine 4.0 ölçüm paneli, doğrulanmış arama biçimi ve geri dönüş nedenleri.
- **6.0.0** — Road to 6.0 integrated milestones 5.5–5.9; performance, research, knowledge, workspace and request reliability.
- **5.4.0** — aşama bazlı gecikme ölçümü, planlayıcı güvenilirliği, sınırlı eğitim hızlı yolu ve kaynak ilgisi.
- **5.3.0** — PR #58–59: AI planlayıcı 2.0, güvenli eşdeğer önbellek, kalıcı vektör altyapısı ve performans iyileştirmeleri.
- **5.1.2 ve sonraki ara geliştirmeler** — Auto, Memory 4.0, Smart Context, kredi motoru, araştırma, çalışma alanı ve model analitiği.

[GitHub](https://github.com/yigit32111/nexus) · [Dağıtım](https://nexus-ifn5.onrender.com/) · [Ödeme altyapısı](docs/billing.md)
