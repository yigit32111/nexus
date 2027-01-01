# Hızlı yanıtlar

Sistem sahibi olarak [Hızlı yanıtlar](/admin?view=knowledge) bölümünü aç. Sayfa kayıtları otomatik yükler. Üst satır yayının hangi hesapları kapsadığını gösterir.

1. **Kendi yanıtım** seçiliyken soruyu ve cevabı yaz. İstersen onaylı bir cevabı kopyalayıp değiştir. Bu işlem ilk kaydı değiştirmez. Kaynak alanı gerekmez.
2. **Diğer soru yazımları** alanına her satırda bir ifade olacak şekilde en fazla 10 alternatif ekle. Soru başına sınır 180, cevap için 1.500 karakterdir. Kişisel bilgi ekleme.
3. **Sohbet önizlemesi** bölümünde sonucu incele. **Yıl örneğini kullan** düğmesi soru ve alternatifleri doldurur. Örneğin `Şu an {{yıl}} yılındayız.` metnindeki yıl, yanıt verildiği anda Türkiye saatine göre hesaplanır. Elle yazılan 2027 sabit kalır.
4. **Taslak kaydet** ile incelemeyi sonraya bırak veya **Onayla ve yayımla** ile kaydı onayla. Aktif bir kaydı taslağa almak yayını durdurur. Kaydı kapatmak soru yazımlarını saklar. Silmek onları yeniden kullanılabilir hale getirir.
5. Sistem sahibi olarak yayımladığın soruyu normal sohbette yaz. Seçili platform modeli, yanıt tarzı ve hafıza ayarı değişmeden kalır. Sadece son mesajın tamamı eşleştiğinde **Yönetici yanıtı** görünür. **Her zaman yeni cevap oluştur** veya **Yapay zekâyla yeniden oluştur** hazır yanıtı atlar. Yayını durdurduğunda bu yol da kapanır.

Diğer hesaplarda ve kaynaklı sözlükte ortak havuzun dağıtım ayarları geçerlidir. Auto, yeni sohbet, standart ayarlar, kapalı hafıza ve açık hızlı yanıt tercihi gerekir. Sistem sahibinin kendi yanıtını denemesi ortak havuz dağıtımından bağımsızdır.

**Kaynaklı sözlük** bölümünde mevcut referans, cevap ve inceleme kuralları korunur. Aynı yazımda onaylı yönetici cevabı önceliklidir. Kaynaklı bir kayıt için biçimlendirme veya anlam benzerliği seçenekleri yönetici cevabını genişletmez.

## Yönetim

- Kayıtlarda soru, cevap ve alternatiflere göre ara. Kapalı kayıtları yeniden açmak için düzenle ve tekrar onayla. Eski sürümü düzenleyiciye almak yayın yapmaz.
- **Kullanım istatistikleri** UTC günleriyle 1, 7 veya 30 günlük ölçümler ile geri bildirimleri sunar. Panel son 500 kayıt ve sürümü, en sık kullanılan 100 kaydı gösterir.
- **Yayın ayarları ve bakım** içinde yayını durdurabilir, kategoriye göre geçerlilik süresi belirleyebilir ve toplu işlemleri onaylayabilirsin. Kendi yanıtların için başlangıç süresi 365 gündür. Süresi dolan yanıtları yeniden onaylamak gerekir.
- GET /api/cache için hesap başlığı, yönetici işlemleri için sistem sahibi ve aynı köken kontrolü gerekir. İstek sınırı süreç ve hesap başına dakikada 40 işlemdir. Gövde sınırı sistem sahibi için 16 KiB, diğer hesaplar için 8 KiB'dir. Oturumlu kullanıcılar yalnız imzalı geri bildirim gönderebilir.
