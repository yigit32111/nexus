# Faz 1–5 takip raporu • 29 Aralık 2026

Başlangıç sürümü 8.1.0, Virginia, e4ada78. PR #467 kapsamındaki tek yeni şema güncellemesi 29 Aralık 2026 tarihinde Virginia üzerinde uygulandı. RLS, servis rolü, iki tetikleyici, dört indeks ve kaydedilen SQL gövdesi kontrol edildi. Canlı satış açılmadı. Resmî sürüm numarası korunuyor.

| Bulgu | Düzeltme ve doğrulama sınırı |
|---|---|
| A01 · P1 | Pro Plus için 499 TL, aylık dönem, tek ürün, imzalı hesap ve fiyat bağını kontrol eden Paddle yolu eklendi. Eski Pro işaretçisiz işlem makbuzları geçerli. Yeni satış için mevcut canlı kontrollerin yanında benzersiz PADDLE_PRICE_PLUS ve PADDLE_PLUS_CHECKOUT_ENABLED=true gerekir. Satışları durdururken fiyat kimliğini saklayın. İade, iptal ve yenileme makbuzları bu kimlikle işlenir. Yedi yerel Paddle testi geçti. Gerçek satış ve sağlayıcı sandbox kabulü yapılmadı. |
| A02 · P1 | Fiyat bilinmiyorsa katı limitte kasa okunmadan PRICE_UNAVAILABLE döner. Teklif mikrodolar cinsindendir. Yönetici geçerli fiyat tavanı sayısını, kullanıcı giriş ve çıkış oranlarını görür. 12 sağlayıcının tamamında fiyat kapsamı yok. |
| A03 · P1 | Virginia organizasyonunun planı Free. [Supabase parola koruması](https://supabase.com/docs/guides/auth/password-security) Pro ve üzeri gerektiriyor. Otomatik satın alma veya üçüncü tarafa parola iletimi yapılmadı. |
| A04 · P1 | [Main kural tanımı](../../.github/rulesets/main.json) değişiklik isteği, on zorunlu GitHub Actions kontrolü, çözümlenmiş görüşmeler ve zorla yazma/silme engeli içeriyor. GitHub yönetim yazma isteğine 403 verdi. Kural etkin değil. Yetkili yönetici önce mevcut kuralları kontrol etmeli, aynı kural yoksa POST /repos/yigit32111/nexus/rulesets ile tanımı uygulamalı ve etkin kontrolleri doğrulamalı. |
| A05 · P2 | On kayıt sahip incelemesinde. Otomatik onay yok. Her dilde kaynak, soru, cevap ve TTL doğrulanmalı. Özel bağlam ve BYOK istekleri kapsam dışında kalmalı. |
| A06 · P2 | API yalnız oturum sahibinin etkin kataloğundan varsayılan modeli döndürüyor. Kayıt onayı gelmeden seçim değişmiyor. İlk Auto seçimi dışında kullanıcı seçimi korunuyor. SQL tetikleyicisi silme, devre dışı bırakma ve katalogdan çıkarma sırasında ilgili varsayılanı temizliyor. |
| A07 · P2 | GET /healthz yalnız çalışan web sürecini denetliyor. Oturum, ücretli işlem ve bağımlılık çağrısı yok. İlk dağıtımdan sonra Render healthCheckPath için /healthz ayarlanmalı. Hata ve gecikme alarmı ile gerçek dış servis sağlığı ayrıca doğrulanmalı. Smart Router raporu son 15 dakika ve son 64 örnekte ilk içerik ve gövde sürelerinin ayrı P50, P95 ve en yüksek değerlerini gösteriyor. |
| A08 · P2 | Ölçüm beklemeden dönüyor. Süreç başına en çok 16 yazma ve 1,5 saniye zaman aşımı var. Fazlası atılır. Kapanan süreçte ölçüm kaybı olabilir. Sayaçlar yönetim ekranında yerel sürece aittir. Muhasebe ve yetki kararları bundan bağımsız. |
| A09 · P2 | Virginia geçmişiyle 13 ad ve sürüm eşlendi. Eski 26 SQL dosyası ve testleri korundu. Sıfırdan PG17 kurulumu, anonim yetki sınırı ve yedek geri yükleme denendi. Supabase Preview önceki main üzerinde eksik uzak sürümler nedeniyle başarısızdı. GitHub Supabase Preview bağlantısı eski Tokyo projesini gösteriyor. O projenin migration geçmişi Virginia ile uyumlu değil. Yanlış projede migration repair çalıştırmayın. |
| A10 · P2 | Metin adaptörleri ve iki dilli kapalı sözlük yerel test edildi. Gerçek sağlayıcı erişimi, cihaz, çıktı kalitesi ve doğal trafik oranları doğrulanmadı. |
| A11 · P3 | Denetim tablosu UUID birincil anahtar, hediye yetkileri iki dış anahtar indeksi ve geri bildirim zaman indeksi kazandı. Eski indeks silinmedi. Büyük tabloda UUID ekleme kilit ve yeniden yazma maliyeti doğurabilir. Üretim öncesi tablo boyutu ve bakım penceresi incelenmeli. |

## Şema geçmişi ve geri dönüş

Virginia başlangıcından önceki dosyalar [legacy](../../supabase/legacy) altında tutulur. Bu dosyaları yeni kurulumda çalıştırmayın. Altı eksik başlangıç kaydı yalnız migration DDL geçmişinden alındı. Son üç değişikliğin SQL gövdesi, işlem sarmalayıcısı ile şema bildirimi ayrılarak karşılaştırıldı. 20261228195000 → 20261229114054, 20261228212000 → 20261229114104, 20261229121000 → 20261229132409. Başka bir ortamda eski sürüm kimliği uygulanmışsa önce o ortamın migration listesini karşılaştırın. Geçmişi otomatik değiştirmeyin.

Tek yeni migration 20261229191034. Önce eşleşen şema ve yedeği doğrulayın. CI, tek kullanımlık PG17 + pgvector hizmetinde anon, authenticated ve service_role rolleri hazırken PG_CONTAINER ile scripts/ci-virginia.sh çalıştırır. Yerel auth ve storage tabloları asgari taklitlerdir. Gerçek Supabase projesinin tamamı yedeklenmedi. Geri dönüşte uygulamayı önceki sürüme döndürüp bakım tetikleyicisini devre dışı bırakın. Eklenen sütun ve indeksler eski kodla uyumludur. Süresi dolup temizlenen veriler ancak önceki yedekten geri getirilebilir.

Bakım yeni anonim ölçüm yazıldığında en çok on dakikada bir kilit atlayarak mevcut nexus_cache_cleanup işlevini çağırır. En fazla 500 süresi dolmuş kayıt EXPIRED olur. Otuz günü geçen 5.000 ölçüm ve doksan günü geçen 1.000 oy bir partide temizlenebilir. Trafik veya analitik yoksa bakım ilerlemez. Yoğun trafikte birikme ve tetikleyici süresi izlenmelidir.

## Tarihli fiyatlar ve ölçüm

29 Aralık 2026 tarihinde [Groq](https://console.groq.com/docs/models) ve [DeepSeek](https://api-docs.deepseek.com/quick_start/pricing/) fiyatları incelendi. Standart metin, indirim uygulanmadan, milyon token başına USD giriş / çıkış olarak Groq openai/gpt-oss-20b 0,17 / 0,36 ve openai/gpt-oss-120b 0,33 / 0,71. DeepSeek deepseek-flash 0,30 / 1,20 ve deepseek-v4-pro 1,32 / 3,96. Tavanlar 28 Ocak 2027 00.00 UTC itibarıyla geçersizdir. Boş NEXUS_BYOK_RATES bu listeyi kullanır. Dolu değer tüm listeyi değiştirir. {} bütün varsayılanları kapatır. Tahmin sağlayıcı faturası veya kur garantisi sağlamaz.

Yerel Node 22 sentetik testinde 1.384 örnek, 416 doğru isabet, 964 doğru ret, 4 kaçırılan eşleşme, 0 yanlış isabet ve 300 özel örnekte 0 sızıntı ölçüldü. Precision %100, recall %99,05. Bu kapalı kavram ölçümü gerçek çok dilli sağlayıcı başarısını veya canlı tasarrufu göstermez.
