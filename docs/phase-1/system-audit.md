# NEXUS Faz 1 • 28 Aralık 2026

## Kapsam ve sürüm

Başlangıç anlık görüntüsü yigit32111/nexus main 835b5b9. package.json, son release v8.1.0 ve Render live SHA eşleşiyor. Yerel work a7e8b3e (7.3.0) eskiydi. Değişiklikler development/8.2.0-phase-1 dalında. Sürüm, fiyatlar, üretim yapılandırması ve veriler korunuyor. İnceleme bütün ağacı sayım ve bağımlılık araçlarıyla taradı. Ayrıntılı kod okuması riskli akışlar ve özelliklerin giriş noktalarına odaklandı. Tüm satırlar elle doğrulanmadı.

| Başlangıç ölçüsü | Web | Desktop |
|---|---:|---:|
| GitHub dal sayısı |475|1|
| İzlenen dosya |1188|1|
| Git blob toplamı, bayt |4210581|224|
| Kod satırı |56270|0|
| Açık PR / issue |0 / 1 (#346 CI başlangıcı)|0 / 0|
| Son commitler |835b5b9, f11fd3a, 3fb1e7e|21baf84|
| Son yayınlar |8.1.0, 8.0.0, 7.4.0-rc1, 7.3.0|yok|

Ölçüm git ls-tree -rl ve git archive 835b5b9 içindeki LF sayısı. TS 21428, TSX 8175, MJS 20424, JS 30, CJS 77, CSS 3203, SQL 2933. app, components, lib, utils, types, packages, proxy.ts ve next.config.ts alt kümesi 526 dosya ve 33087 satır. Testler ve migration dahil toplam ile ürün alt kümesini toplamayın. Dal listesi branches.txt içindedir.

En büyükleri package-lock.json 150591 B, tests/browser-workspace.mjs 76357 B, lib/core/interface-language.ts 63235 B, README.md 36398 B, foundation.css 30349 B ve ChatWorkspace.tsx 25357 B. 384 tests, 334 lib, 120 docs, 92 app, 85 components, 51 supabase, 46 scripts, 21 packages dosyası. 38 app/api route, 13 page. README, SECURITY, CHANGELOG, docs/database, docs/8.1.0.md ve önceki kabul belgeleri mevcut. Çalışma grafiği başlangıçta 476 düğüm, 1227 kenar, 20 dinamik import ve sıfır döngü. Dinamik girişler, test yardımcıları ve elle çalışan SQL nedeniyle referanssız görünen dosyalar silinmedi.

## Teslim zinciri

Next 16.4.6, React 19.3.1, TypeScript, Supabase SSR/JS, QuickJS, pdf-parse, pdfmake, docx, pptxgenjs, GSAP, Playwright 1.56.1. 12 workflow. alpha-ci yayın, credit/support/benchmark izole SQL, security-audit tarama, SDK paketleme, full-system ve isolated-performance kontrollü test, iki kabul ve iki sürüm yayın işi. setup-node 22. SDK PR çalışmaları aynı PR için yenisi gelince iptal ediliyor, npm indirmeleri kilit dosyasıyla saklanıyor. Release ve bağımlılık düzeltme simülasyonları farklı girdiler kullandığından ayrı kaldı.

GitHub main protected=false. scripts/check-release.mjs güncel main SHA ve beş başarılı push işini arıyor. PR başarısı yayın izni vermez. Render nexus Free, main, autoDeploy=no, özel healthCheckPath boş. Önceki sürüm f11fd3a devre dışı. Geri dönüş için önceki doğrulanmış dağıtımın şema uyumunu kontrol edin, Render rollback sonrası anonim smoke ve sürüm kontrolü yapın. Bu işlem denenmedi. Özel veri içerebilecek ham loglar alınmadı.

[Envanter](feature-inventory.md) · [Borç](technical-debt.md) · [Testler](test-results.md) · [Mimari](architecture.md) · [Performans](performance-baseline.md) · [Veritabanı](database-review.md) · [Güvenlik](security-review.md) · [Ödeme](billing-review.md) · [Önbellek](cache-review.md) · [Arayüz](ui-ux-review.md) · [Desktop](desktop-readiness.md) · [Geçiş](phase-2-readiness.md)
