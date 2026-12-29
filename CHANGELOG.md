# Değişiklik günlüğü

## 8.2.0 · Kişisel API ve hızlı yanıtlar

- Kişisel API bağlantılarıyla metin modelleri için ayrı bütçe ve kullanım takibi eklendi.
- Hızlı yanıtlar yalnızca onaylanmış, geçerli kayıtları kullanır. Kullanıcı bu özelliği ayarlardan seçebilir.
- Smart Router 2.0, geçmiş sıkıştırması ve model sağlık ölçümleri eklendi.
- Yönetim panelinde sağlayıcı izinleri ve maliyet kapsamı görülebilir. Ayarlar sadeleştirildi.
- [Sürüm notları](docs/8.2.0.md) ve [işletim koşulları](docs/phase-5/closeout.md).

## 8.1.0 · Kararlılık ve performans

- Ayarlarda yüklü Sohbet ve Çalışma geçmişlerini ayrı ayrı veya birlikte silebilirsin. Onay ekranı konuşma sayısını gösterir.
- Üyelik doğrulanamadığında eski Pro bilgisi kullanılmaz. Arka arkaya odaklanma istekleri azaltıldı.
- Çalışma modundan çıkarken bağlantı parametreleri korunur. Yönetim sayfasında son yanıt süreleri ve hata sayıları görülebilir.

## 8.0.0 · Sohbet ve Çalışma

- Çalışma modundaki 14 araç aynı konuşmanın yanında açılır. Eski araç bağlantıları desteklenir.
- İki bağımsız model yanıtını ve sentezi tek görevde alabilirsin. Araştırma, grafik ve belge adımları birleştirilebilir.
- Başlamadan önce model çağrılarını ve dış araştırma sorgusunu gözden geçir. Üretilen belgeleri indirmeden önce düzenleyebilirsin.

## 7.4.0 · Core Stabilization RC1

- Sohbet gönderimi, kurtarma ve gezinme ayrıldı. Yarım kalan yanıtlar korunuyor. Ücretsiz yönlendirme, istek gönderilmeden önce fiyat sınırını doğruluyor.
- Türkçe ve İngilizce araştırma sorguları, kaynak çelişkileri ve alıntı kontrolleri geliştirildi.
- Hesap ve proje sınırları, hafıza onayı, unutma ve cihazlar arası değişiklik kontrolü güçlendirildi.
- Akış sırasında yerel geçmiş yazımları birleştirildi. Canlı ses arayüzü gerektiğinde yükleniyor.
- Tarayıcı kaynak denetimi ve tüm API yöntemleri için oturumsuz erişim testi eklendi.

[Yayın kapsamı ve geri alma](docs/7.4-readiness.md). Bu sürüm adayının kapsamı 0–6. fazlardır.

## Önceki geliştirme · Advanced Research & Memory

- Kaynak tekilleştirme, Unicode bağlantılar, boş başlıklar, tekrar eden sağlayıcı kayıtları ve kanıt sınırları düzeltildi.
- İsteğe bağlı araştırma planı, kaynak sıralama, alıntı inceleme ve hesap kapsamlı istek birleştirme eklendi.
- Proje ve sürüm odaklı hafıza seçimi, gizlilik kontrolleri ve araştırma durumları geliştirildi.
- Çevrimdışı SDK inceleme işlevleri ve 100 örnekli karşılaştırma eklendi.

[Doğrulama, eksikler ve geri alma](docs/7.4-release-notes.md). Uygulama sürümü 7.3.0 olarak korunuyor.

### Ek doğrulamalar ve geliştirmeler

- Aynı önekle başlayan proje adları için hafıza ve araştırma kapsamı ayrıldı.
- İsteğe bağlı tahmini arama bütçesi, sağlayıcı seçimi, bildirilen kullanım ve maliyet ölçümleri eklendi.
- Alıntı paneli çelişen kaynakları birlikte gösterebiliyor. Yerel SDK ve Skill kaynak kimliği ve alıntı özeti üretebiliyor.
- Bağımsız PostgreSQL oturumları, Redis kesintisi, tarayıcıda kaynak karşılaştırma ve SDK tüketimi test edildi.
