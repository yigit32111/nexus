# Anahtar saklama ve tehdit sınırı

Yönetilen KMS bağlantısı bulunmadığından Node crypto AES-256-GCM seçildi. Her yazmada rastgele 12 bayt nonce, 16 bayt tag ve AAD içinde alan etiketi, sürüm, doğrulanmış hesap UUID, provider ve connection UUID kullanılır. Anahtar versiyonları veritabanı dışında tutulur. Anahtar halkası yoksa bağlantı veya üretim yapılamaz.

Girdi kontrolsüz password alanında, gönderimde ve modal kapanışında temizlenir. Sadece aynı origin POST gövdesi kullanılır. Üretimde HTTPS zorunludur. Tarayıcıya yalnız son dört karakter döner. Yönetim, yedek, model istemi, kullanıcı tercihleri ve response cache içine credential gönderilmez. Hatalarda ham sağlayıcı metni aktarılmaz. JavaScript belleğindeki stringlerin fiziksel silinmesi garanti edilemez. Reverse proxy ve APM gövde/Authorization kaydını kapatın. Vault ve DB yetkisini aynı anda kaybeden bir sunucu anahtarları okuyabilir.

Rotasyon için bağımsız yeni sürümü secret store'a ekleyin, aktif sürümü değiştirin ve önceki sürümü geçici olarak koruyun. Doğrulanmış yenileme, test ve anahtar değiştirme yeni zarf üretir. Eski sürümde kayıt kalmadığını ve geri yükleme gereksinimini kontrol etmeden eski anahtarı kaldırmayın. Silme yeni işlemleri keser, sağlayıcıya ulaşmış isteklerin geri alınması garanti edilmez. Olay halinde kullanıcı sağlayıcıdan da anahtarı iptal etmelidir.
