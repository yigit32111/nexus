# Yerel ölçüm ve sınırlar

Node 22.24.0 ile node --experimental-strip-types tests/cache-benchmark.mjs. Kapalı sözlüğe yönelik 1384 sentetik eşleşme çifti, 872 uygun sorgu (%63,01). 416 TP, 964 TN, 4 FN, 0 FP. Precision %100, recall %99,05, F1 %99,52, FPR %0, FNR %0,95. 300 özel girdi reddedildi. Hiçbir özel örnek aday üretmedi. Çiftlerin %30,06'sı doğru pozitif. Trafik hit oranı ölçülmedi.

Aritmetik çiftleri ağırlıklı veri seti, TR/EN alternatifleri ve tanınmayan dört doğru ifade içerir. Sorgu-aday doğrulamasını sınar. HNSW ile geniş veri setinde uçtan uca erişim, gerçek embedding modeli veya doğal kullanıcı dağılımını temsil etmez. Model eğitilmedi. Dış çağrı yapılmadı.

|Katman|P95 ms|Ölçüm sınırı|
|---|---:|---|
|L1|0,00045|10000 sıcak Map okuması, saat çözünürlüğüne yakın|
|Redis 7 GET|0,047|Ağsız container, 10000 istek, concurrency 1, redis-benchmark. Render bağlantı maliyeti hariç|
|pgvector|0,5251|PostgreSQL 17, 1000 kayıt, 500 SQL sorgusu, tests/cache-latency.sql. Ağ hariç|
|Normalizasyon|0,00277|yerel JS|
|concept-1|0,00422|yerel kavram kodlama|
|Cosine ve aday kontrolü|0,0157|tek aday|
|Sıcak exact servis|2,033|500 istek, sahte DB|
|Semantik servis|0,419|500 istek, sahte DB ve sıralı aday yanıtı|

Servis ölçümü MEASURE_CACHE=1 node --experimental-strip-types --test tests/global-cache.test.mjs. HTTP oturumu ve DB ağı kapsam dışı. 100/500 ms canlı sunucu hedefleri doğrulanmadı.

Faz 2 → 3 tüm statik JS 2017150 → 2034301 bayt, CSS 219263 → 219263 bayt. İlk ekran boyutu değildir. Kapalı bayraklarla tests/local-load.mjs 3×176 yerel istek, 8 eşzamanlı, 0 hata. Son tur P50/P95/P99 47/165/237 → 33/116/151 ms. Faz 3 ilk tur 35/363/1034 ms. Örnekler ve ortam değişken olduğundan kazanç kanıtlanmadı.

## 31 Aralık 2026 · İki dilli soru kalıpları

Önceki 32 doğal soru ile 16 olumsuz ifade, tests/quick-answers.test.mjs içinde kalıcı regresyon örneklerine dönüştürüldü. Girdi sentetiktir. Geliştirme öncesinde görülen örneklerden oluştuğu için sonuçlar bağımsız bir dil değerlendirmesi veya üretim isabet oranı değildir.

| Ölçüm | b910dc1 | Geliştirme dalı |
|---|---:|---:|
| Doğru kavramı tanıma | 14/32 | 28/32 |
| Kaçırma | 18 | 4 |
| Yanlış kavrama yönlendirme | 0 | 0 |
| Olumsuz ifadeyi ortak havuza kabul | 0/16 | 0/16 |
| Kişisel bağlamlı isteği ortak havuza kabul | 0/224 | 0/224 |

Ayrı 1.384 örnekli kıyaslamada 420 doğru eşleşme, 964 doğru ret ve sıfır yanlış kabul ölçüldü. Bu iki küme kısmen örtüşür. Toplamları bağımsız örnek sayısı olarak kullanmayın. Yeni testler ayrıca üretilen her soru kalıbı için fazladan bağlam, tarih, olumsuzluk, dil değişikliği ve özel veri eklerini denetler.

Kapsam Türkiye ve Almanya başkentleri, fotosentezin tanımı ve elma sözcüğünün Almanca karşılığıyla sınırlıdır. Tam kalıp dışındaki ifadeler normal model yoluna döner. Tanınan her ifade otomatik yanıt almaz. Standart Auto ayarları, kişisel bağlamın olmaması, kullanıcı tercihi ve doğrulanmış güncel kayıt gerekir. Yönetici tarafından tam eşleşme için kaydedilmemiş alternatiflerde ayrıca anlamsal eşleşme izni ve doğrulama gerekir.

Tekrar ölçmek için Node 22 ile `node --experimental-strip-types --test tests/quick-answers.test.mjs tests/cache-feedback.test.mjs`, `node --experimental-strip-types tests/cache-benchmark.mjs` ve Playwright kurulu ortamda `node tests/browser-cache.mjs` çalıştırın.
