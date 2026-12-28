# Önbellek kapsamı ve Faz 3 taslağı

|Katman|Veri ve sınır|Geçerlilik ve izolasyon|
|---|---|---|
|private-response-cache|yanıt 100, plan 200 girdi, varsayılan 512 KiB ayrı bütçeler|120 sn mutlak TTL, LRU, hesap ve payload özeti. Model, normalize soru, sıcaklık ve çıktı sınırı anahtara girer.|
|research-intelligence|temizlenmiş kanıt, 100 girdi 512 KiB|hesap ve sorgu. Varsayılan 120 sn, doğrulanmış boş 10 sn, sabit sonuçta yenileme için 30 sn ek. invalidate ve taze sorgu yolu var.|
|distributed-response-cache ve distributed-research-cache|Render Redis veya ayrı REST depolama, yanıt 8192 bayt sınırı|120 sn PX, hesap ve namespace bazlı HMAC indeks, AES-256-GCM zarf. Araştırmada sadece elle girilmiş izinli genel tanım.|
|model-router ve model-health|ortak katalog ve içeriksiz sağlık|120 sn tek katalog yenilemesi, model gözlemi 200 kayıt, 1 saat yaş, kademeli bekleme.|

Bellekte tek soru, ücretsiz, hafıza kapalı, ek/proje/Gem/özel prompt/araştırma/karşılaştırma/ses yokken tanım yanıtı aday. Dağıtık yol ayrıca açık izin, anonim olmayan hesap, izinli ders konusu ister. completion-policy eksik sonuç, model değişimi ve belirsiz maliyeti dışlar. Yerel hit uzaktan anahtar üretimini atlar. D01 düzeltmesi bekleyen Redis okumalarını iptal eder. Sağlayıcı kataloğunda tek yenileme sözü var, yanıtlar için süreçler arası tek üretim garantisi yok. Kullanıcılar arası yanıt paylaşımı açılmadı.

Redis kapasitesi ve hit oranı ölçülmedi. 10000 eşzamanlı 8 KiB yanıt salt içerikte 78,125 MiB gerektirir, zarf, anahtar ve eviction payı eklenmeli. Bellek, evictions, gecikme ve isabet sayaçlarını ayrı izleyin. Oran sınırı deposuyla birleştirmeyin.

Virginia vector kurulu. Faz 3 öncesi cache-equivalence, distributed-cache-envelope, inference ve completion-policy için sürümlü içerik sınıflayıcı, ayrı vektör şeması, silme/TTL ve salt gözlem karşılaştırması tasarlanmalı. Kişisel veri, araç, zaman hassasiyeti ve bağlam varsa devre dışı kalmalı. Örnek olarak trafiğin %10'u uygun, bunların %30'u güvenli hit ise çağrı tasarrufu %3. Ücretsiz üretimde doğrudan API tasarrufu sıfır olabilir. Embedding, depolama ve yanlış cevap maliyetini ayrıca ölçün.
