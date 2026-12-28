# 44 sistemin özellik envanteri

Kapsam, satırdaki işlev ve test ile sınırlı. WORKING yerel doğrulama veya hizmet metaverisi, PARTIALLY WORKING bazı yolların doğrulandığı, CONFIGURATION REQUIRED harici yapılandırma gerektiren, UNVERIFIED gerçek cihaz veya hizmetle doğrulanmayan işlevdir. Canlı uçtan uca garanti verilmez. Yerel araçların bağımsız sunucu uçları yoktur. Görünür olup kısıtlı kalan işlemler son sütunda belirtilmiştir.

UI adları components/*.tsx, WorkPanel app/workspace altında. C = lib/core, H = lib/chat, W = lib/workspace, B = lib/billing. Uçlar app/api altında, tablo adlarında nexus_ öneki kısaltıldı. Test adları tests/*.test.mjs kökleri veya tam dosya adları. F hesaplı Free ve üstü, P Work (Pro/Plus, uygun hediye veya yönetici), A yönetici, O sahip, – bağımsız. DB sütunu birincil veri bağımlılığını gösterir.

|İşlev ve amaç|UI veya çağıran → kaynak / API|DB / dış servis|Erişim|Test|Durum ve sınır|
|---|---|---|---|---|---|
|Chat mesajlaşma|app/ChatWorkspace → H/workspace-send → chat|chats, usage_logs / OpenRouter|F|chat-pipeline|PARTIALLY WORKING gerçek yanıt yok|
|Work görev alanı|WorkPanel → W/use-work-job → work/jobs|work_jobs / chat|P|work-route|PARTIALLY WORKING yerel görev testi|
|NEXUS Auto ücretsiz seçim|ModelPicker → C/model-router → chat|model_health / katalog|F|auto-rate-limit-fallback|WORKING fiyat ve yedek seçim kuralları|
|Model Picker seçim|ModelPicker → C/model-picker → models|credit_wallets / katalog|F, ücretli yetkiye bağlı|model-picker|WORKING seçim mantığı|
|OpenRouter çıkarım|chat → H/provider-request|usage_logs / OpenRouter|F/P|public-catalog.mjs|PARTIALLY WORKING yalnız metaveri|
|AI Routing uygunluk|chat → C/model-policy|model_health / katalog|F/P|model-policy|WORKING bağlam ve fiyat sınırı|
|Streaming canlı metin|H/workspace-stream → H/response-transport → chat|chats / SSE|F|chat-response-transport|WORKING sentetik kesinti|
|Memory hatırlama|MemorySettings → memory, W/memory-consent|memory_snapshots, user_settings / Supabase|F, bulut izinli|memory-snapshot-api|PARTIALLY WORKING canlı izin denenmedi|
|Gems belge destekli asistan|GemModal → gems/docs, gems/index|gem_docs, gem_passage_vectors_v4 / embedding|F, dosyalı Work P|gem-upload|PARTIALLY WORKING indeks ayara bağlı|
|Projects gruplama|Sidebar → H/cloud-history → chat|projects, chats / Supabase|P proje bağlamı|workspace-projection|PARTIALLY WORKING ayrı proje API yok|
|Research kaynak bulma|W/use-research-search → research|core_daily / arama|P|research-grounding|CONFIGURATION REQUIRED canlı kaynak yok|
|Deep Research derin tarama|aynı hook depth=deep → research|core_daily / arama|P|advanced-research|CONFIGURATION REQUIRED 45 sn istemci sınırı|
|Canvas belge düzenleme|CanvasPanel → W/canvas-cloud-client → canvas/cloud|canvas_snapshots / Supabase|P bulut|canvas-cloud-http|PARTIALLY WORKING bulut dağıtım ayarlı|
|Artifacts dışa aktarma|ArtifactCard → artifacts|– / docx, pdfmake, pptxgenjs|P|artifacts-v58|WORKING üretim mantığı|
|Code Lab kod çalıştırma|CodeLab → W/code-lab|– / tarayıcı|P|workspace|PARTIALLY WORKING dil çalışma zamanına bağlı|
|Python Sandbox yalıtılmış Python|CodeLab → python-sandbox → W/python-sandbox|– / Pyodide|P|python-sandbox|PARTIALLY WORKING gerçek CDN doğrulanmadı|
|JavaScript Sandbox kod değerlendirme|CodeLab → W/code-lab-worker|– / QuickJS|P|workspace|WORKING yerel worker, sunucu yok|
|Multi-AI karşılaştırma|WorkspaceAssist → chat comparison|usage_logs / OpenRouter|P|chat-work-boundary|PARTIALLY WORKING ayrı kullanıcı adımları|
|Agent Mode onaylı yazım|WorkspaceAssist → chat, W/agent-engine|usage_logs / OpenRouter|P|agent-engine-v2|PARTIALLY WORKING otonom araç yok|
|Workflows çok aşamalı görev|WorkflowBuilder → work/jobs|work_jobs / chat|P|work-recovery|PARTIALLY WORKING gerçek görev denenmedi|
|Science Simulator deney|ScienceSimulator → W/science-simulator|– / yerel|P|science-simulator|WORKING bağımsız API yok|
|Math Studio hesaplama|MathStudio → W/math-studio|– / yerel|P|math-studio|WORKING bağımsız API yok|
|Student Dashboard öğrenim özeti|StudentDashboard → W/student-workspace|– / yerel|P|student-workspace|WORKING bağımsız API yok|
|Study Lab çalışma|StudentStudyLab → W/study-engine|– / yerel|P|study-engine|WORKING çekirdek hesap|
|Study Planner takvim|StudentStudyPlanner → W/study-planner|– / yerel|P|study-planner|WORKING ayrı eşitleme yok|
|PDF Notebook belge soruları|StudentPdfNotebook → workspace/pdf, chat|usage_logs / pdf-parse, OpenRouter|P|pdf-notebook|PARTIALLY WORKING gerçek çıkarım yok|
|Interactive Charts grafik|InteractiveChart → C/data-count-chart|– / yerel|P araç alanı|data-count-chart|WORKING veri hazırlama|
|Image Studio görsel üretme|ImageStudio → image/generate|image_storage_assets / OpenAI veya OpenRouter|O|image-assets|CONFIGURATION REQUIRED genel Pro erişimi yok|
|Video Analysis klip inceleme|H/use-file-input → H/clip-frames → chat|usage_logs / OpenRouter|P|native-clip-input|PARTIALLY WORKING kareler veya onaylı video|
|Voice konuşma|LiveVoiceModal → H/use-dictation → chat|usage_logs / cihaz, OpenRouter|F cihaz bağlı|voice-stream|UNVERIFIED gerçek mikrofon yok|
|File Upload ek yükleme|H/use-file-input → C/chat-attachments → chat|chats / belge ayrıştırma|P|local-image-input|PARTIALLY WORKING cihaz kodekleri değişir|
|Authentication oturum|app/login → utils/supabase, proxy.ts|auth.users / Supabase|F|account-bootstrap|PARTIALLY WORKING gerçek OAuth yok|
|Billing satış yönetimi|app/plans → billing/checkout → B/server|credit_wallets / ödeme sağlayıcı|F/P|billing-catalog|CONFIGURATION REQUIRED D07|
|Paddle ödeme olayı|PaddleSandbox → billing/webhook → B/paddle-pro|billing olayları / Paddle|O sandbox, F satın alma|paddle-sandbox, paddle-pro|CONFIGURATION REQUIRED Plus kapalı|
|Credits bakiye|app/plans → status, H/completion-ledger|credit_reservations, credit_wallets / RPC|F/P|credit-engine.sql|WORKING izole SQL|
|Admin Dashboard izleme|app/admin → admin/*|usage_logs / Supabase|A/O|dashboard-metrics|PARTIALLY WORKING gerçek panel açılmadı|
|Support Center talep|SupportCenter → support, admin/support|support_tickets / Supabase|F/A|support-policy|PARTIALLY WORKING gerçek talep yazılmadı|
|Developer SDK istemci|packages/router, research, intelligence|– / modüle bağlı|–|npm run test:sdk|WORKING yerel paketler|
|MCP araç erişimi|harici istemci → mcp, developer-mcp|developer_access_v1 / bearer|kamu veya izin|developer-access|CONFIGURATION REQUIRED kapsam izni|
|PWA çevrimdışı navigasyon|OfflineNavigation → public/nexus-offline.js|– / Service Worker|–|rc3-offline|PARTIALLY WORKING kurulum denenmedi|
|Cache yanıt tekrarı|chat → C/private-response-cache|– / süreç|F|private-cache-expiry|WORKING D01 giderildi|
|Redis dağıtık saklama|C/distributed-response-cache, C/render-cache-redis|– / Redis veya REST|sunucu|distributed-response-cache|CONFIGURATION REQUIRED kapasite bilinmiyor|
|Supabase kimlik ve kalıcılık|utils/supabase → SQL, Auth, Storage|Postgres / Supabase|F/P/A|memory-snapshot.sql|PARTIALLY WORKING gerçek görev denenmedi|
|Render yayın|Next server → scripts/check-release.mjs|– / Render|kamu|dağıtım kaydı|WORKING canlı SHA doğrulandı|

Kayıt app/login içinde register modudur. Ayarlar, yan menü, proje ve araçlar bağımsız URL gerektirmeyen bileşenlerdir. Sadece yerelde hesap yapan bir araç bozuk bağlantı sayılmadı. Genel kullanıcı için Image Studio üretimi ve Paddle Plus satın alımı açık kabul edilmemeli.
