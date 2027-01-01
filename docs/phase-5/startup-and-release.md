# İlk açılış ve yayın güvenliği

## Sunucu başlangıcı

Node 22 ve npm start kullanılır. Redis tanılaması aynı Node sürecinde Next.js ile birlikte başlar. Eski sıralı prestart adımı kaldırıldı. Tek seferlik bağımsız tanılama için `npm run check:cache` var. Anahtar biçimi, sentetik anahtarlar, zaman sınırları ve önbellek hata davranışı değişmedi. Redis kesintisi temel HTTP sürecinin başlamasını engellemez.

GET veya HEAD ile gelen çerezsiz, Authorization başlıksız ilk ziyaretlerde yalnız ana sayfa, karşılama, giriş, parola yenileme, planlar ve yardım belgeleri için ara katmandaki oturum istemcisi oluşturulmaz. Sayfa başına nonce ve gizlilik başlıkları korunur. Oturumlu trafik, özel belgeler, OAuth callback ve API istekleri aynı yetki kontrollerinden geçer.

Sunucudaki `/healthz` yolu yalnız süreç sağlığını bildirir. Operatör betiği en fazla 90 saniyelik tek sağlık isteğinden sonra ayrı 15 saniyelik sürede manifest commit'ini doğrular. Uyku sonrası bekleme süresi milisaniye olarak ayrıca yazdırılır. Yanlış gövde, yönlendirme veya yanlış commit başarısızlıktır. Bu sınırlar Render sağlık denetiminin zaman aşımını değiştirmez.

## Üretim ayarları

1. [Virginia web servisi](https://dashboard.render.com/web/srv-dc1gufajnfac738oco00/settings) için Health Check Path alanını `/healthz` yapın. Render'ın [HTTP kontrolü](https://render.com/docs/health-checks) beş saniye içinde 2xx veya 3xx bekler. Kontrolü ayarlamak 15 dakikalık [Free plan uykusunu](https://render.com/docs/free) kaldırmaz. Kesintisiz hazır sunucu için sürekli çalışan örnek ve ayrı bütçe kararı gerekir.
2. [GitHub kuralları](https://github.com/yigit32111/nexus/settings/rules) üzerinden [mevcut JSON](../../.github/rulesets/main.json) dosyasını içe aktarın. Zaten varsa ikinci kez oluşturmayın. Hedef yalnız refs/heads/main olmalı. GitHub Actions uygulamasına bağlı 10 kontrol, güncel dal, çözülmüş görüşmeler, PR zorunluluğu, silme ve force-push korumasını doğrulayın. Kural bağımsız insan onayı gerektirmez.
3. GitHub CLI ile erişimi olan bir ortamda `node scripts/check-operations.mjs` çalıştırın. Her üç alanın OK olması beklenir. Eksik GitHub kuralları INCOMPLETE olarak kalır. Bu komut ayarları değiştirmez.

## Yayın kapısı

`node scripts/check-release.mjs <tam-main-sha>` GitHub'da bu depoyu hedefleyen, tam eşleşen tek bir birleştirilmiş PR arar. PR'ın son commit'i ile birleşimin iki ayrı kontrol listesindeki zorunlu GitHub Actions sonuçları başarılı olmalıdır. Beş zorunlu push iş akışı, en güncel main commit'i ve Render Virginia hedef denetimi korunur.

PR'sız main gönderimi, eksik, atlanmış, yinelenen veya yanlış uygulama kimliğiyle üretilmiş zorunlu kontroller yayını durdurur. API erişilemiyorsa ya da sonuçlar eksikse dağıtımı yeniden denemeden önce GitHub durumunu doğrulayın. Geçerli commit'i yeniden yayımlamak için de bu şartlar geçerlidir. Uygulama betiği GitHub'daki yazma yetkisini kısıtlayamaz. Yerel koruma değiştirilse bile doğrudan yazmayı önlemek için GitHub kuralı etkin olmalıdır.
