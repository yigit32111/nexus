# Doğrulama • 260aaf1

- npm ci --ignore-scripts --no-audit --no-fund, npm run lint -- --max-warnings=0, npx --no-install tsc --noEmit ve npm run build başarılı.
- npm test 1486/1486, 37,59 saniye, 0 atlanan. Önceki 1472 teste 14 eklendi. İlk koşuda SettingsModal 304 satır sınırını iki satır geçti. Tercihler GeneralSettings'e taşındı ve sınır korunarak tüm testler tekrar çalıştırıldı.
- scripts/check-client-boundaries.mjs 499 kaynak, 70 statik dosya. scripts/ci-production-smoke.sh 40 API rotası ve 60 metot. Anonim erişim ve origin kontrolleri başarılı.
- tests/global-cache.sql ağsız PostgreSQL 17 ve pgvector ile geçti. İlk DDL denemesinde day takma adı düzeltildi. Taslak ret, yetkiler, doğrulama, vektör, dil, çift oy, karantina, sürüm arşivi, kategori ve bakım denendi.
- tests/browser-cache.mjs Chromium ve WebKit, 320 px, Türkçe/İngilizce, mock API. Klavye, izin, bildirim, yeni cevap ve owner paneli açılışı geçti.
- [Kalite ve hız](performance-benchmark.md). 100 eşzamanlı yerel okuma bir yüklemeye indi. Redis davranış testi sahte komut sınırında. Gerçek Redis yalnız izole GET ölçümünde kullanıldı. Çok sunuculu yarış ve gerçek owner oturumuyla baştan sona yönetim doğrulanmadı.

GitHub Actions sonuçları PR kontrollerinde tutulur. Bu çalışma canlı kullanıcı verisi, ücretli sağlayıcı veya production DB kullanmadı.

Ek kurulum denemesinde postgres rolünde geçen vektör testi service_role için extensions şema izninin eksik olduğunu gösterdi. Yalnız bu role USAGE eklendi. Taze veritabanında SQL regresyonu uygulama rolüyle, TTL ve toplu arşiv önizlemesi dahil geçti. İzole Redis 7 üzerinde SET PX 500 NX, ikinci kilidin reddi ve süre sonrası yeniden alma geçti.
