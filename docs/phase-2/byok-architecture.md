# Kişisel API mimarisi

Faz 1 ana dalı a0fe79c. Ürün sürümü 8.1.0. Değişiklikler varsayılan kapalı. [Kurulum](configuration.md), [API](api-reference.md), [kullanım](user-guide.md), [testler](test-results.md).

lib/ai/types.ts üyelikten bağımsız nexus_free, nexus_credits ve personal_api türlerini tanımlar. İlk ikisi mevcut otomatik veya açık ücretli model seçimiyle, sonuncusu byok/sağlayıcı/bağlantı-UUID/model birleşimiyle temsil edilir. İlk kayıt mevcut Auto davranışını korur. Yeni abonelik türü yoktur. Ücretli seçim kararını sunucu verir.

1. SettingsModal üzerinden dinamik PersonalConnections yüklenir. Giriş formu bağlanırken anahtarı yalnız yönetim API'sine iletir. Sunucu oturumu ve hesap başlığını eşleştirir. Salt okunur doğrulama tamamlanınca katalog ve zarf aynı transaction içinde saklanır.
2. use-personal-models yalnız açık hesapta DB metadata'sını yükler. Sağlayıcıya açılış çağrısı yapılmaz. Hesap değişimi ve BroadcastChannel yenilemesi eski sonuçları geçersiz kılar. Ana model tercihi ve favoriler mevcut hesap ayarlarında kalır. Personal preferences uç noktası açık kişisel varsayılanı ayrıca tutar.
3. workspace-send hedefi gösterir ve metin paylaşım kapsamı ister. İstemci yalnız seçilen metni gönderir. validation kimlik, hız, Work ve geçmiş kontrollerinden sonra planlayıcıdan önce kişisel kola ayrılır. Sunucu provider, revision, sahiplik, katalog, izin ve bütçeyi yeniden kontrol eder.
4. Tek istek kimliğiyle SQL rezervasyonu alınır. Adaptör sadece seçili sağlayıcıyı çağırır. SSE veya JSON cevabı mevcut response-transport ve geçmiş yazıcısına döner. NEXUS kredi defteri ve cevap cache'i bu kola girmez. İptal upstream isteği durdurur. Geçmiş kalıcıdır, kişisel SSE yeniden bağlanabilir sunucu işi olarak tutulmaz.
5. Usage ve admin paneli SQL toplamlarını kullanır. Kullanıcı bazlı ham prompt kaydı yok. [Kredi ayrımı](billing-isolation.md), [güvenlik](credential-security.md), [DB](database-design.md).

Bu sürümün kişisel yolu metin sohbetidir. Ücretli ek araçlara, Work işlerine veya dosyalara sessiz geçiş yoktur. Bu özelliklerin NEXUS kaynaklı akışları devam eder.
