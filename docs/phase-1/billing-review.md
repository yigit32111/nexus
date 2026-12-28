# Kredi ve ekonomi

B/offers (lib/billing/offers.ts) kod fiyatları Free 0, Pro 249 TL ve 2 USD kullanım, Plus 499 TL ve 5 USD, ek 149 TL ve 1,50 USD karşılığı mikro-USD. Kullanım hakkı gerçekleşmiş gider değildir. app/plans ve api/billing/checkout canlı Paddle yolunda Plus satın alımını kapatıyor. Genel katalog, ödeme sağlayıcısı ve gerçek satış ayrı doğrulanmalı. Fiyat değişmedi.

model-policy tahmini rezervasyonu (cachedInputCeiling veya prompt × girdi, completion × çıktı, istek, görsel ve varsa web ek ücreti toplamı) × 1,25 × 10⁶ yukarı yuvarlayarak hesaplar. Normal sohbet sınırı 400000 mikro-USD, onaylı hesap bütçesi özel yol. completion-ledger tek sunucu requestId ile bakiye, hediye veya sahibi ayırır. Bilinen maliyet için idempotent RPC en fazla üç deneme yapar. Gönderim öncesi iptal sıfır, belirsiz 5xx veya eksik usage açık tutardır. Aynı kullanıcı eyleminin iki bağımsız HTTP kimliği üretmesi SQL replay testiyle tamamen dışlanamaz.

Paddle sandbox sahip kontrolünde. billing/webhook Paddle imzasını doğrular, sandbox ve canlıyı ayırır. Lemon için ham gövde, imza, mağaza ve mod kontrolü var. paddle-pro, paddle-sandbox, billing-ledger, gift-pro, billing-unknown-cost-holds ve credit-concurrency yerel senaryoları yenileme, iptal, refund ve yarış mantığını sınar. Canlı işlem yapılmadı.

## Aylık örnek model, TL

Varsayım yalnız Pro satışı, aktiflerin %8'i ücretli. Kişi başı brüt gelir 19,92 TL. USD 40 TL senaryo kuru, Pro başına ortalama 1,20 USD tüketim, herkes için diğer API'ler 0,02 USD. Ortalama API 4,64 TL. Barındırma, DB ve cache tutarları planlama girdisidir. Vergi, komisyon, personel ve iadeler hariç. Başa baş Pro sayısı = yukarı yuvarla((altyapı + 0,80 × N) / (249 − 48)). Kişi başı gider tüm kalemleri içerir.

|Aktif|API|Hosting|DB|Cache|TL/kişi|Brüt gelir|Başa baş Pro|
|---:|---:|---:|---:|---:|---:|---:|---:|
|100|464|400|1000|0|18,64|1992|8|
|1000|4640|1200|1200|400|7,44|19920|18|
|10000|46400|6000|4000|2000|5,84|199200|100|
|100000|464000|40000|30000|12000|5,46|1992000|806|

Render hizmeti Free olarak görünüyor. Bu tablo kapasite veya fatura kanıtı değildir. API faturası, vergi ve gerçek dönüşüm oranı bilinmiyor. 100 kişide 8 Pro'nun tamamı 2 USD kullanırsa toplam gider 2120 TL olur ve brüt gelirden 128 TL fazla çıkar.
