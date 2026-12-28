# Yerel doğrulama kaydı

Node 22.24.0, npm kilidi, 4 vCPU, Playwright 1.56.1 Noble ve ağdan ayrılmış PostgreSQL 17 kullanıldı. Fixture için NEXT_PUBLIC_SUPABASE_URL örnek alan adı ve yayımlanabilir anahtar yer tutucusu. Üretim parolası, gerçek ödeme ve gerçek hesap yok.

|Komut / kontrol|Sonuç|
|---|---|
|npm ci, Node 22 ile npm ci --no-audit --no-fund|248 paket kuruldu|
|npm run lint -- --max-warnings=0, npx --no-install tsc --noEmit|geçti|
|npm test, 322 test dosyası|başlangıç 1443/1443, güncel 1446/1446, 42,59 sn, atlanan 0|
|npm run build ve node scripts/check-client-boundaries.mjs|geçti, 477 kaynak ve 65 varlık|
|check-runtime-graph, audit-migrations, check-env|geçti, iki eski migration uyarısı|
|npm run test:sdk, tests/public-catalog.mjs|geçti, 12 ücretsiz, 5 görsel uyumlu, 0 çıkarım|
|npm audit ve npm audit --omit=dev --audit-level=moderate|0 bildirim|
|bash scripts/ci-production-smoke.sh|geçti, 38 rota, 53 metot ve çapraz kaynak reddi|
|credit-ci adımları, support-v2, benchmark ve ci-provider-correlation, ci-work-dispatch|geçti, kredi 10/20, benchmark 1/8, iş 1/2 kabul|
|browser-research-evidence, browser-header-render, browser-chat-performance, browser-history-storage|geçti, beş tuşta 0 ek başlık çizimi, geçmiş 2, taslak 0, akış 1 ek çizim|
|scripts/phase-1-viewports.mjs|360/360, ayrıntı ui-ux-review.md|

Yeni regresyonlar Redis'te bekleyen okuma iptali, geçersiz boyut ve uzun sohbet önizlemesi. İki mevcut kaynak eşleşme testi ilk refactor sonrası kırıldı. Üretim kodundaki sahiplik ifadesi korunarak düzeltildi. Katalog için gereken NODE_USE_ENV_PROXY genel çalıştırmada stderr uyarısı üretti ve intro testi başarısız oldu. Bayrak yalnız ağ isteyen sürece ayrıldı. Test silinmedi.

İlk ağsız public-browser koşusunda üç UI modu geçti, Pyodide CDN bağlantısı engellendi. Bu aşama ile sentetik workspace için son karar PR'ın NEXUS Release CI verify işinde izlenmeli. CI sonuçları her commit ile değişir. [Güncel kontroller](https://github.com/yigit32111/nexus/actions). Gerçek staging, canlı ödeme, canlı model denemesi, gerçek hesap ve üretim yükü kapsam dışı.
