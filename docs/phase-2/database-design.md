# Veritabanı

Virginia Faz 1 şeması 37 public tablo. Yeni migration supabase/migrations/20261229114054_nexus_byok.sql mevcut üyelik ve sohbet tablolarına dokunmaz. Tek transaction, altı tablo, RLS ve doğrudan anon/authenticated erişiminin kaldırılması. service_role kullanan sunucu oturumdan türetilmiş kimlikle işlem yapar.

- nexus_provider_connections hesap başına her sağlayıcı için bir bağlantı, revision UUID, maskeli son dört, katalog ve bütçe JSONB saklar. Çocuk model ve bütçe tabloları yerine doğrulama ile aynı anda yenilenen sınırlı metadata kullanılır.
- nexus_provider_credentials, connection_id FK ile şifreli zarfı tutar. Silmede cascade. nexus_provider_preferences isteğe bağlı kişisel varsayılan kimliği tutar. Silinmiş seçim okunduğunda Auto döner.
- nexus_byok_usage anahtarı kullanıcı ve istek kimliği. Silinen bağlantı referansı NULL olur. Hesap ve sağlayıcı toplamı korunur. Böylece silip yeniden bağlamak bütçeyi sıfırlamaz.
- nexus_byok_flags ve nexus_byok_audit etkinleştirme ve işlem sonucunu saklar. Hesap silinince kişisel kayıtlar zincirleme silinir. Gövde ve anahtar saklanmaz.
- nexus_byok_connect ve nexus_byok_reserve hesap kapsamlı transaction kilidi alır. revision çakışması eski anahtarı reddeder. nexus_byok_summary en fazla 93 günlük aralık için API tarafından çağrılır. Yönetici toplulaştırmasında bağlantı ve kullanıcı kimlikleri çıkarılır.

İlk kurulum hatası transaction rollback ile geri alınır. Yayın sonrası öncelikle bayrakları kapatın, silme hizmetini koruyun, açık rezervasyonları inceleyin, önceki kodu kullanın. Veri içeren tabloları otomatik düşürmeyin. Yedek ve anahtar halkasını ayrı yönetip izole geri yükleme provası yapın. Üretim migration uygulanmadı.
