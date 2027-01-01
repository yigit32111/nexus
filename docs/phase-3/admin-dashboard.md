# Hızlı yanıtlar

Sistem sahibi olarak [Hızlı yanıtlar](/admin?view=knowledge) bölümünü aç. Sayfa kayıtları otomatik yükler. Üstteki **Yanıtlarımı kimler görebilir?** alanı, kendi yazdığın mevcut ve gelecekteki tüm onaylı yanıtlar için geçerlidir.

- **Sadece ben** başlangıç seçeneğidir. Başka hesaplar hızlı yanıtları açmış olsalar bile bu kayıtları alamaz.
- **Tüm kullanıcılar** seçimini onayladığında, yayın açıksa oturum açan herkes normal sohbette tüm Nexus modellerinde bu yanıtları otomatik alabilir. Hafızayı kapatmak veya kaynaklı sözlüğü etkinleştirmek gerekmez.
- Seçim sunucuda kaydedilir. **Sadece ben** seçimine dönmek yeni eşleşmeleri kapatır. Önceden gönderilmiş mesajları değiştirmez. Yayını durdurduğunda iki kapsam da durur.

## Yanıt ekleme

1. **Kendi yanıtım** seçiliyken soruyu ve cevabı yaz. İstersen onaylı bir cevabı kopyalayıp değiştir. Bu işlem ilk kaydı değiştirmez. Kaynak alanı gerekmez.
2. **Diğer soru yazımları** alanına her satırda bir ifade olacak şekilde en fazla 10 alternatif ekle. Soru başına sınır 180, cevap için 1.500 karakterdir. Kişisel bilgi ekleme.
3. **Sohbet önizlemesi** bölümünde sonucu incele. **Yıl örneğini kullan** düğmesi soru ve alternatifleri doldurur. Örneğin `Şu an {{yıl}} yılındayız.` metnindeki yıl, yanıt verildiği anda Türkiye saatine göre hesaplanır. Elle yazılan 2027 sabit kalır.
4. **Taslak kaydet** ile incelemeyi sonraya bırak veya **Onayla ve yayımla** ile kaydı onayla. Aktif bir kaydı taslağa almak yayını durdurur. Kaydı kapatmak soru yazımlarını saklar. Silmek onları yeniden kullanılabilir hale getirir.
5. Sistem sahibi olarak yayımladığın soruyu normal sohbette yaz. Seçili platform modeli, yanıt tarzı ve hafıza ayarı değişmeden kalır. Son mesajın tamamı eşleştiğinde kayıtlı cevap gelir. Sohbette normal NEXUS mesajı görünür. Özel bir rozet, kayıt bilgisi veya kredi satırı eklenmez. Mesajın altındaki oy düğmelerinden geri bildirim gönderebilirsin. **Her zaman yeni cevap oluştur** veya **Yeniden üret** hazır yanıtı atlar. Yayını durdurduğunda bu yol da kapanır.

Yalnızca kaynaklı sözlük için ortak havuzun dağıtım yüzdesi, Auto, yeni sohbet, standart ayarlar, kapalı hafıza ve açık hızlı yanıt tercihi gerekir.

**Kaynaklı sözlük** bölümünde mevcut referans, cevap ve inceleme kuralları korunur. Aynı yazımda onaylı yönetici cevabı önceliklidir. Kaynaklı bir kayıt için biçimlendirme veya anlam benzerliği seçenekleri yönetici cevabını genişletmez.

## Yönetim

- Kayıtlarda soru, cevap ve alternatiflere göre ara. Kapalı kayıtları yeniden açmak için düzenle ve tekrar onayla. Eski sürümü düzenleyiciye almak yayın yapmaz.
- **Kullanım istatistikleri** UTC günleriyle 1, 7 veya 30 günlük ölçümler ile geri bildirimleri sunar. Panel son 500 kayıt ve sürümü, en sık kullanılan 100 kaydı gösterir.
- **Yayın ayarları ve bakım** içinde yayını durdurabilir, kategoriye göre geçerlilik süresi belirleyebilir ve toplu işlemleri onaylayabilirsin. Kendi yanıtların için başlangıç süresi 365 gündür. Süresi dolan yanıtları yeniden onaylamak gerekir.
- GET /api/cache için hesap başlığı, yönetici işlemleri için sistem sahibi ve aynı köken kontrolü gerekir. İstek sınırı süreç ve hesap başına dakikada 40 işlemdir. Gövde sınırı sistem sahibi için 16 KiB, diğer hesaplar için 8 KiB'dir. Oturumlu kullanıcılar yalnız imzalı geri bildirim gönderebilir.
