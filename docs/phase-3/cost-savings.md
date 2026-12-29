# Aylık maliyet senaryoları

30 gün, mesajların %20'si uygun, isabet oranı sadece uygun aramalar üzerinden. İstek başına üç DB işlemi × 0,000002 USD ve bir Redis işlemi × 0,000001 USD varsayıldı. Yerel vektörün harici API bedeli sıfır. Ek CPU ve barındırma 5 USD, insan doğrulaması 10 USD/ay varsayıldı. Gerçek sayaç ve fiyat sözleşmesi değildir. Mevcut uygulamada yalnız ücretsiz Auto için brüt API tasarrufu 0 USD. İlk gider sütunu bu özelliğin ek maliyetidir. Diğer ürün giderleri hariçtir.

Duyarlılık örneği B, aynı trafik karışımında çağrıların %25'inin 0,002 USD maliyetli olduğu tamamen varsayımsal bir senaryodur. B'de aylık gider, kalan model çağrıları ve cache gideridir. Net = brüt − altyapı − doğrulama. Bu sürüm ücretli istekleri cache'e yönlendirmez. Yeniden üretim için node tests/cache-scenarios.mjs çalıştırın.

|Mesaj/gün|Hit %|Hit/ay|Auto ek gider $|Auto net $|B brüt $|B net $|B toplam $|
|---:|---:|---:|---:|---:|---:|---:|---:|
|1000|10|600|15.04|-15.04|0.30|-14.74|29.74|
|1000|20|1200|15.04|-15.04|0.60|-14.44|29.44|
|1000|30|1800|15.04|-15.04|0.90|-14.14|29.14|
|1000|40|2400|15.04|-15.04|1.20|-13.84|28.84|
|1000|50|3000|15.04|-15.04|1.50|-13.54|28.54|
|1000|60|3600|15.04|-15.04|1.80|-13.24|28.24|
|10000|10|6000|15.42|-15.42|3.00|-12.42|162.42|
|10000|20|12000|15.42|-15.42|6.00|-9.42|159.42|
|10000|30|18000|15.42|-15.42|9.00|-6.42|156.42|
|10000|40|24000|15.42|-15.42|12.00|-3.42|153.42|
|10000|50|30000|15.42|-15.42|15.00|-0.42|150.42|
|10000|60|36000|15.42|-15.42|18.00|2.58|147.42|
|100000|10|60000|19.20|-19.20|30.00|10.80|1489.20|
|100000|20|120000|19.20|-19.20|60.00|40.80|1459.20|
|100000|30|180000|19.20|-19.20|90.00|70.80|1429.20|
|100000|40|240000|19.20|-19.20|120.00|100.80|1399.20|
|100000|50|300000|19.20|-19.20|150.00|130.80|1369.20|
|100000|60|360000|19.20|-19.20|180.00|160.80|1339.20|
|1000000|10|600000|57.00|-57.00|300.00|243.00|14757.00|
|1000000|20|1200000|57.00|-57.00|600.00|543.00|14457.00|
|1000000|30|1800000|57.00|-57.00|900.00|843.00|14157.00|
|1000000|40|2400000|57.00|-57.00|1200.00|1143.00|13857.00|
|1000000|50|3000000|57.00|-57.00|1500.00|1443.00|13557.00|
|1000000|60|3600000|57.00|-57.00|1800.00|1743.00|13257.00|
