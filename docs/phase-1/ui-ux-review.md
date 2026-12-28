# NEXUS Gold arayüz değerlendirmesi

Playwright 1.56.1, ağdan yalıtılmış container, Next production fixture. scripts/phase-1-viewports.mjs 320×568, 375×812, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900, 1920×1080 ve 2560×1440 ölçülerini sırayla uyguladı. Chromium, Firefox, WebKit üzerinde 12 yol × 10 ölçü × 3 motor. 360 kontrolde 2 px üzeri belge taşması, 5xx veya pageerror yok.

- /, /welcome, /login, /reset-password, /help ve /plans doğrudan açıldı. Register, login sayfasındaki mod.
- /workspace, /dashboard, /admin, /admin/support, /admin/floorplan ve /studio/images oturumsuz /login sayfasına gitti. Bu sonuç özel ekranın içini doğrulamaz. Gerçek paylaşım ID'si kullanılmadı.
- 1366×768 ilk açılışında kök sayfa Chromium FCP/LCP 1628/1864 ms, Firefox 975/1351 ms, WebKit FCP 853 ms. Destekleyen motorlarda ilk gözlemde layout shift toplamı 0. Tek örnek, tam oturum CLS veya saha ölçümü değil.
- browser-smoke Türkçe ve İngilizce geçişi, hydration, yardım, planlar ve giriş navigasyonunu kapsar. browser-workspace ayrı sentetik hesaplarla Chat/Work, Sidebar, ayarlar, seçim, Memory, Canvas, taslak ve geçmiş akışlarını hedefler.
- Belge genişliği kontrolü bileşen içi kırpılma, modal odak tuzağı, ekran okuyucu, dokunma hedefi, fiziksel klavye, gerçek mobil klavye ve animasyon kare hızını garanti etmez. Tüm butonların elle doğrulandığı iddia edilmez. Tasarım değiştirilmedi.
