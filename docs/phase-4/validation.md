# Ölçüm ve sınırlamalar

Node 22.24.0 · 46b00ea. npm ci --ignore-scripts --no-audit --no-fund, npm run lint -- --max-warnings=0, npx --no-install tsc --noEmit, npm run build ve yerel smoke başarılı. 41 API rotası, 61 yöntem, 504 kaynak dosyası ve 70 statik varlık. Runtime graph 1308 kenar, 27 dinamik import, sıfır döngü.

npm test 1496/1496, atlanan 0. Yeni 10 test arasında oturum ve owner sınırı, maliyet kapsamı, gölge karşılaştırması, sıkıştırma ve tek sahte sağlayıcı isteği var. İlk tam koşuda eski gecikme kontrolü başarısız oldu. Sağlayıcı gövdesi alınırken süre ölçülerek maliyet kontrolünün etkisi çıkarıldı. Test korunarak tümü yeniden çalıştırıldı.

## Sentetik deney

node --experimental-strip-types scripts/router-v2-benchmark.mjs

108 mevcut soru × 10, 60 sentetik model. Kısa çıktı kapasiteleri, yavaş modeller ve ücretli adaylar kasıtlı olarak karıştırıldı. Her seçimin ücretsiz olduğu doğrulandı. Her denemede 4096 token çıkış hedefi var. Süreler yalnız seçim kodu için yerel örnektir.

|Politika|P50 ms|P95 ms|Farklı öneri|Hedefin altında seçilen model|
|---|---:|---:|---:|---:|
|disabled|0,018|0,223|0|620|
|shadow|0,072|0,452|950|620|
|active|0,063|0,517|950|0|

Tekrarlanan uzun Türkçe örnekte UTF-8 JSON 91543 bayt, mevcut sıkıştırma 39016 bayt, yeni sıkıştırma 37074 bayt. Ek azalma yaklaşık %4,98. Aynı anlamın her koşulda korunacağı veya token faturasının bu oranda düşeceği söylenemez.

Canlı model kalite karşılaştırması, çoklu instance istatistiği, gerçek harcama farkı ve gerçek owner oturumunda tarayıcı kabulü doğrulanmadı. Ücretli yapay zekâ çağrısı yapılmadı.
