# Doğrulanmış bilgi

lib/cache/catalog.ts iki dilde Ankara, Berlin, fotosentez ve elma çevirisi ile 0–99 tam sayı toplama/çıkarma örnekleri içerir. Sayısal cevaplar bağımsız aritmetik kuralla belirlenir. Britannica ve Cambridge referanslı dil ve bilgi örnekleri yönetici inceleme önerileridir. Migration hiçbir cevabı otomatik onaylamaz.

Yönetici öneri seçer, kaynağı kontrol eder, eşanlamlı alternatifleri ekler, incelemeye gönderir. Kaynaklı sözlükte serbest soru, değiştirilmiş cevap ve bilinmeyen URL kabul edilmez. Düzenleme doğrulamayı kaldırır. VERIFIED için kaynak, dil, bağlam, bütünlük, haklar, güncellik ve cevap doğruluğu insan tarafından teyit edilmelidir. 100 puan bu kabulü temsil eder. Otomatik doğruluk olasılığı değildir.

## Yönetici yanıtları

Sistem sahibi [Hızlı yanıtlar](admin-dashboard.md) içinde ayrı bir `manual-1` kaydı oluşturabilir. Bu kayıtta kaynak boştur ve yönetici onayı bağımsız kaynak doğrulaması sayılmaz. Onaylı cevap sadece açıkça tanımlanan soru ve alternatiflere uygulanır. Benzerlik araması ve Redis bu metni kullanmaz. Kayıtlar katalogla aynı sürümleme, süre, geri bildirim ve kapatma kurallarını kullanır.

Yanlış veya eski işaretleri inceleme ekranına düşer. En az yedi günlük e-postası doğrulanmış üç ayrı hesabın aynı sürümde olumsuz bilgi bildirimi karantina yaratır. Bir hesap ve sürüm için tek oy vardır. Karantina sonrası yeniden inceleme gerekir.
