# Gizlilik sınırı

Kullanıcı metni, belge, prompt ve model çıktısı ortak kütüphaneye yazılmaz. Exact anahtarı onaylı ifadenin normalize hali, sürüm, kimlik ve epoch üzerinden SHA-256 ile üretilir. Özet bir gizlilik garantisi sağlamaz. Özel bilgi sınıflandırmadan geçemez. Vektör yalnız bilinen kavram ve operatör özelliklerinden yerelde çıkarılır.

Kişisel model doğrulaması önce döner. Kişisel geçmişten geri dönüş ve geçici sohbet istemcide katılım işaretini göndermez. Birden çok mesaj sunucuda reddedilir. Kasıtlı olarak geçmişi saklayan istemci dahi havuza herhangi bir metin yazamaz. Geçmiş, kişisel belge ve tool çağrıları paylaşılmaz. Katkı tercihi hesap kapsamlı yerel bir tercih olarak saklanır. Toplama veya otomatik aday üretme yolu yoktur.

İstatistiklerde rastgele olay UUID, zaman, katman, süre, gölge durumu, tahmini çıktı ve varsa kanonik kayıt UUID bulunur. Bypass için içerik yoktur. Kullanıcı oyları tekrar önleme amacıyla ayrı UUID içerir ve hesap silinince temizlenir. Yanıt imzası kayıt, hesap ve sürüme bağlıdır. Kullanıcı oyları panelde yalnız toplu sayılır. Sunucu ve erişim günlüklerinde istek gövdesi kaydını kapalı tutun.
