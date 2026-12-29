# Sağlık ve maliyet takibi

Owner için /admin ekranında Smart Router 2.0 ve Cost Intelligence 2.0 görünümü, salt okunur GET /api/admin/routing ile aynı süreç özetini kullanır. Oturum ve owner kontrolü yapıldıktan sonra private, no-store yanıt verilir. Bu endpoint dış servis çağırmaz. İstek gövdesi, kullanıcı kimliği, sohbet, anahtar ve sağlayıcı yanıtı saklanmaz.

- En fazla 200 model ve model başına 64 örnek tutulur. Süreç yeniden başlatılınca pencere kaybolur. Redis ve Supabase üzerindeki mevcut sağlık kayıtları korunur. Yeni yüzdelikler instance bazındadır.
- Fiyatlar mevcut katalog yüklemesinden gelir. USD/milyon metin tokenı, istek ve görsel başına USD, önbellek fiyat tavanı, gözlem zamanı, 120 saniyelik geçerlilik ve fiyat sürümü bulunur. Boş katalog veya tarihi geçen veriler null döner. Sürüm, sıralı fiyat alanlarının SHA-256 özetinin ilk 16 hex hanesidir.
- Son yedi UTC gününün en fazla 1000 kullanım kaydından en yüksek maliyetli 20 model gösterilir. Ağırlıklı birim maliyet, geçerli tutarı ve pozitif toplam token sayısı birlikte olan kayıtlardan hesaplanır. Geçersiz ve bilinmeyen maliyetler ayrı sayılır. Maliyeti 0 olan gerçek kayıtlar hesaplamaya girer. Tokenlar tahmin içerebilir. Ücretsiz etikette pozitif maliyet inceleme uyarısıdır. Sıfır maliyet garantisi değildir.
- Ücretlendirme, rezervasyon, iade, kişisel bütçe ve ödeme tabloları değişmedi. Yeni DB migration gerekmez.

## Kabul ve geri dönüş

Önce staging ortamında yalnız shadow açın. Hata, iptal, farklı seçim, kapasite, TTFT, yanıt doğruluğu ve kısmi kayıt oranlarını inceleyin. Farklı kararların kalitesini bağımsız değerlendirmeden active seçmeyin. Sıkıştırmayı ayrı deneyin. Manuel model sapması, ücret, veri sızıntısı veya bağlam kaybında iki bayrağı kapatıp süreçleri yeniden başlatın. Production ortamında hiçbir bayrak değiştirilmedi.
