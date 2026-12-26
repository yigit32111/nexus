# Araştırma değerlendirmesi

Karşılaştırma tabanı 9aa6055, yani önceki performans fazı sonundaki 7.3.0. Node 22.24.0, aynı bağımlılıklar ve aynı mutlak test dosyaları iki kaynak ağacında kullanıldı. tests/fixtures/advanced-retrieval.mjs içindeki 100 ayrı TR/EN örneğin 20'si güncel bilgi, 15'i teknik doküman, 15'i ürün ve fiyat, 15'i çok kaynaklı araştırmadır. Diğer 35 örneğin sonuçları [hafıza değerlendirmesinde](memory-evaluation.md).

## Kalite

| 65 arama ve 130 işaretli ifade | Başlangıç | Yeni |
|---|---:|---:|
| Recall@2 | 0,8846 | 1,0000 |
| Precision@2 | 0,5000 | 0,6154 |
| MRR@2 | 1,0000 | 1,0000 |
| nDCG@2 | 0,9107 | 1,0000 |
| Kabul edilen ifadelerde doğru alıntı oranı | 65/130 | 65/65 |
| İşareti çözümlenebilen ifade | 130/130 | 130/130 |
| Kabul edilenlerde desteksiz ifade oranı | %50 | %0 |
| Geçersiz numara | 0 | 0 |

İlk iki sırada ikili ilgililik etiketleri ve sorgu başına ortalama kullanıldı. 50 soruda bir, 15 soruda iki ilgili belge var. Bu nedenle Precision@2 tavanı 80/130. Her set bir reklam, bir gerçek hedef, bir yardımcı veya ilgisiz belge ve izleme parametreli kopya içerir. Ölçüm RRF ve prepareWebSources sonrasında yeni rankEvidence adımını karşılaştırır. İnternetten canlı belge toplamaz.

Her sorguda bir alıntı aynen aktarılır, diğerinin sayısı 9999 yapılır. Eski incelemenin needsReview üretmemesi vekil kabul ölçütüdür. Yenide yalnız SUPPORTED kabul edilir. Eski kontrolün kapsamı daha dardır. İki yöntemin sonuçları üretilen yanıtların doğruluk oranı olarak yorumlanamaz. İşaretsiz iddialar, dolaylı anlatım ve bağımsız insan etiketleriyle kör değerlendirme gereklidir.

## Gecikme

Her hücre milisaniye cinsinden p50 / p95. Üç çalışmada kaynak ağaçlarının sırası değiştirildi. Ham örnekler birleştirildi ve en yakın üst sıra alındı.

| İşlem | n / sürüm | Başlangıç | Yeni |
|---|---:|---:|---:|
| Yerel cache okuma | 1950 | 0,012 / 0,045 | 0,021 / 0,110 |
| QUICK soğuk | 90 | 5,154 / 7,818 | 6,050 / 8,423 |
| STANDARD soğuk | 90 | 5,140 / 7,165 | 5,311 / 6,464 |
| DEEP soğuk | 90 | 4,612 / 5,534 | 5,350 / 6,709 |
| QUICK sıcak | 90 | 0,028 / 0,125 | 0,110 / 0,236 |
| STANDARD sıcak | 90 | 0,023 / 0,093 | 0,064 / 0,122 |
| DEEP sıcak | 90 | 0,020 / 0,031 | 0,062 / 0,184 |

tests/research-benchmark.mjs gerçek gatherEvidence akışını yerel taşıyıcıyla çalıştırır. Bir istek aynı anda çalışır. Üç ısınma turu sonrası 30 farklı anahtarın her biri iki kez okunur. Sahte ağ yalnız test dosyasındadır. Tavily 3 ms gecikmeli üç sentetik belge döndürür. Diğer uçlar 503 verir. Her modda ilk tur yeterlidir. Eski kod mod etiketlerini kullanmaz. Her soğuk örnekte bir Tavily isteği, sıcak örneklerde sıfır çağrı ölçüldü. Boş sonuç, ek kota reddi ve iptal ayrıca sınanır. Ek kontrollerin maliyeti çoğu profilde görülür. Genel bir hızlanma sonucu çıkarılamaz.

Yerel sıcak p95 500 ms altındadır. 5 ve 15 saniyelik canlı arama hedefleri, çok turlu en kötü durum, gerçek hosting süresi, sağlayıcı gecikmeleri ve cevap başı dolar maliyeti ölçülmedi. Sağlayıcı harcaması bilinmediğinde null kullanılır. Gerçek ödeme veya inference çağrısı yapılmadı.

## Tekrar çalıştırma

Aşağıdaki komutları aynı makinede uygulayın. İlki git ağacını değiştirmeyen geçici kopya kurar. Çalışma dizini modül seçimini belirler.

~~~sh
root="$PWD"
base="$(mktemp -d)"
git archive 9aa6055 | tar -xf - -C "$base"
ln -s "$root/node_modules" "$base/node_modules"
for tree in "$base" "$root" "$root" "$base" "$base" "$root"
do
  (cd "$tree" && node --experimental-strip-types "$root/tests/evaluate-retrieval.mjs" --raw)
  (cd "$tree" && node "$root/tests/research-benchmark.mjs" --raw)
done
~~~

Tek çalışmanın özetini almak için --raw seçeneğini kaldırın. Tekrarlanabilir kalite kontrolü için test verisini sabit tutun. Mevcut scripts/rc3-research-bench.mjs ayrıca 32 adayla 31 örnek üretir. Bu mikro testte önce 1,257 / 2,851 ms ve sonra 1,323 / 2,119 ms ölçüldü. Uçtan uca süre ve RRF sonrası yeni sıralama bu mikro testte yoktur.

## Devam çalışmasının karşılaştırması

9020bb7 ile b0601af aynı makinede ve önceki yöntemle karşılaştırıldı. Üç tekrarda sırasıyla önce/sonra, sonra/önce, önce/sonra dizilimi kullanıldı. Aynı 100 örnekte kalite sonuçları değişmedi. Recall@2, MRR@2 ve nDCG@2 1, Precision@2 0,6154. 65 doğru alıntı kabul edildi. 65 değiştirilmiş ifade desteklenmiş sayılmadı. 35 hafıza örneğinin tamamı iki tarafta da geçti. Yeni senaryoların sonuçları ayrı regresyon testlerindedir. Bunlar mevcut 100 sorunun paydasına eklenmedi.

| İşlem | n / sürüm | 9020bb7 p50 / p95 ms | b0601af p50 / p95 ms |
|---|---:|---:|---:|
| Yerel hafıza geri çağırma | 1050 | 0,098 / 0,451 | 0,115 / 0,398 |
| Yerel önbellek okuma | 1950 | 0,019 / 0,074 | 0,020 / 0,080 |
| QUICK soğuk | 90 | 6,229 / 9,687 | 5,546 / 9,585 |
| STANDARD soğuk | 90 | 5,446 / 8,405 | 4,957 / 8,798 |
| DEEP soğuk | 90 | 5,251 / 8,387 | 4,899 / 8,358 |
| QUICK sıcak | 90 | 0,083 / 1,120 | 0,088 / 0,257 |
| STANDARD sıcak | 90 | 0,064 / 0,248 | 0,067 / 0,730 |
| DEEP sıcak | 90 | 0,058 / 0,141 | 0,062 / 0,109 |

STANDARD sıcak p95 yükseldi, QUICK sıcak p95 düştü. Küçük örneklem ve milisaniye altı süreler nedeniyle genel hız sonucu çıkarılmadı. Yerel HTTP yük testi aynı anda diğer testler çalışırken gerçekleşti. 176 istekte hata görülmedi. Bu koşuda p50 183 ms, p95 884 ms ölçüldü. Bu farklı yük, tablodaki yalnızca araştırma bileşenini ölçen sonuçlarla karşılaştırılamaz.

Maliyet testlerinde 400 mikro USD sentetik operatör fiyatıyla 0, 400 ve 800 mikro USD bütçe sırasıyla 0, 1 ve 2 anahtarlı arama çalıştırdı. Yalnız yerel test taşıyıcısına istek yapıldı. Canlı fatura ve ortalama cevap maliyeti iki sürümde de bilinmiyor. Değerler fiyat önerisi değildir.
