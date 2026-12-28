# Ölçümler

4 vCPU sınırı, 16 GiB, Node 22.24.0, sahte Supabase ayarları, yerel Next production. İlk sürüm 835b5b9, son uygulama 95ad7ed. tests/local-load.mjs sabit karma profil, tur başına 176 istek ve eşzamanlılık 8. Üretimde yük oluşturulmadı.

|Ölçü|Önce|Sonra|
|---|---:|---:|
|Soğuk tur P50/P95/P99 ms|140 / 1161 / 4419|40 / 415 / 1029|
|İkinci tur ms|68 / 232 / 403|37 / 136 / 346|
|Üçüncü tur ms|66 / 175 / 260|35 / 86 / 130|
|Başarısız / toplam|0 / 528|0 / 528|
|.next/static JS toplam bayt|1973848|1973970|
|CSS toplam bayt|216297|216297|
|5000 metin satırı × 1000 projeksiyon, medyan ms|100|12|

Projeksiyon ölçümü Node performance.now ile aynı hesap, boş önizleme Map, 5000 benzersiz id içeren assistant mesajı ve her çağrıda aynı chat referansı doğrulamasıyla yapıldı. Bir ısınma turundan sonra seriler 134,129,98,100,94 ve 12,12,12,12,11. Dizi tahsisi 1000'den 0'a düştü. Bu React ekranının tamamının süresi değildir. JS toplamı 122 bayt arttı, ilk sayfa transferi değildir. Yük sırasında farklı arka plan süreçleri ve derleme önbelleği vardı. İkinci tur P99 geriledi. Sunucu hızlanması için nedensellik iddiası yok.

İlk derleyici adımı 52 sn, sıcak derleme 3,6 sn. Virginia pg_stat_statements anlık genel ağırlıklı ortalaması 47794 çağrı, 1575 ifade, 0,799 ms SQL yürütme. Zaman aralığı ve uygulamaya özel kırılım yok. Sorgu metinleri alınmadı. Render son saat CPU, RAM, istek ve gecikme serileri boş döndü. TTFT, gerçek sağlayıcı, Redis hit, INP, üretim hata ve timeout oranları bilinmiyor. Tarayıcı örnekleri ui-ux-review.md içinde.
