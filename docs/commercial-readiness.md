# NEXUS 7.0 Commercial Edition — hazırlık aşaması 1
Bu güncelleme yalnızca satışa hazırlık görünümü ve yardım rehberidir; sürüm numarası değişmez, gerçek satış etkinleştirilmez.

## Hazırlık paneli
Admin Center > Satışa hazırlık > Hazırlığı kontrol et. Yalnız ana yönetici oturumu erişebilir. Sunucu yapılandırması, test/canlı ortam eşleşmesi, ücretli katalog, kota ve bekleyen maliyetler ayrı kontrollerdir. Başarısız okuma sıfır kabul edilmez. Katalog sayısı sağlayıcıdan gerçek yanıt alındığını ispatlamaz. Paneldeki ödeme akışı bilgisi mevcut uygulama yapılandırmasına dayanır, sağlayıcı mağaza onayını ispatlamaz.

## Yardım merkezi
`/help` giriş yapmadan okunabilen SSS'dir. Paket bilgileri merkezi teklif tanımlarından gelir. Canlı müşteri destek kanalı, talep formu veya hukuki metin değildir.

## Yayın öncesi ayrı doğrulama
- Sorumlu yetişkin işletme yetkilisi: ödeme sağlayıcısı uygunluğu, işletme ve vergi süreçleri, doğrulanmış iletişim kanalı, geçerli bilgilendirme ve sözleşmeler.
- Ayrı test ortamı: başlangıç faturası, yenileme, iptal, tam/kısmi iade, yinelenen ve sıra dışı webhook, başarısız ödeme ve sağlayıcı mutabakatı.
- Gerçek model kullanımı: kota ve maliyet doğrulaması, gecikme ölçümleri, bekleyen maliyet işlemleri, güvenli hata mesajları.
- Müşteri deneyimi: mobil ödeme öncesi bilgilendirme, erişilebilirlik, destek ve veri talepleri süreçleri.
- Kapasite ve operasyon: yük testi, maliyet gözlemi, olay müdahalesi, geri alma planı.

Bu aşamada ödeme düğmeleri, fiyatlar, krediler, mevcut abonelikler, sağlayıcı kimlik bilgileri ve veritabanı şeması değiştirilmez. İnceleme listesi satışa hazır olunduğu anlamına gelmez.
