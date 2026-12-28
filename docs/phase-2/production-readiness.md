# Yayın kararı • kapalı tut

1. Üretimde migration ve bayrak değişikliği yapılmadı. Staging geri yüklemesi, RLS ve hesap silme provası gerekiyor.
2. Özel test hesaplarıyla doğrulama izni, kota, bölge, ücret ve sözleşme uyumu sağlayıcı bazında kontrol edilmeli. Fireworks keşfi dahil canlı yollar UNVERIFIED. [Matris](provider-compatibility.md).
3. Harici anahtar halkası, log ve APM maskelemesi, rotasyon ve kurtarma tatbikatı, yönetim erişim kayıtları ve güvenilir HTTPS origin doğrulanmalı.
4. Bir sağlayıcıyla sınırlı açılış öncesinde hesap başına tek bağlantı, 200 model sınırı, yalnız metin, tekrar bağlanmayan kişisel SSE ve manuel katalog yenilemesi kabul edilmeli. Özel URL desteği yok. Katalogdaki bütün modellerin Chat Completions desteklediği varsayılmamalı.
5. Gerçek zamanlı fiyat tavanları, eksik kullanım ve açık rezervasyonların mutabakatı, birden fazla instance için yönetim hız sınırı ve hesap iptalinde devam eden çağrılar gözden geçirilmeli. Gerçek tasarruf ve sağlayıcı gecikmesi ölçülmedi.
6. Geri dönüşte genel ve sağlayıcı izinlerini kapatın. Silmeyi koruyun. Önceki sürümün deploy kararı ayrı onay gerektirir. Main merge veya release bu fazın parçası değildir.
