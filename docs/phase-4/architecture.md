# Faz 4 • Smart Router 2.0

Bu dal #464 üzerindeki c46d64e ile başlar. Faz 3 değişiklikleri korunur. BYOK ve doğrulanmış hızlı yanıtlar chat validation sırasında erken döner. Planner kendi puanlama, kota ve izin kararını korur. Kişisel yanıt önbelleği isabetinde yönlendirme hesaplanmış olsa bile sağlayıcı gözlemi yapılmaz.

## Politika

NEXUS_ROUTER_V2 varsayılan disabled. Geçersiz değerler kapalı kabul edilir. shadow mevcut kararı uygular, aynı adayların yeni politikada farklı bir seçim üretip üretmediğini ölçer. active yeni kararı kullanır. Her iki durumda da bir seçim için tek sağlayıcı çağrısı yapılır. Mevcut sınırlı yeniden deneme koşulları devam eder.

1. model-router.ts katalog doğrulaması, geçici engeller, hesap kotaları ve maliyet koruması sonrası selectRoute çağırır. Yalnız Auto yanıtları iki politika ile karşılaştırılır. Manuel seçimler ve planner karşılaştırmaya girmez.
2. chooseModel görev türü, görsel, bağlam ve fiyat koşullarını uygular. Mevcut özellik puanından 4 × (1 − sağlanabilir çıktı / istenen çıktı) çıkarılır. Bilinmeyen çıktı sınırı için mevcut 4096 varsayımı kullanılır. Bu kapasite tahmini, gönderilen son token sınırını değiştirmez.
3. Son 15 dakikadaki başarılı yanıtların akışta ilk içerik, JSON modunda tam gövde gecikmesi ayrı ölçülür. En az beş uygun örnekle P95, sırasıyla 2500 ve 10000 ms eşiğine oranlanır. Hata oranı tüm uygun denemelerden alınır. Yeni ceza en çok 5 puandır ve n/(n+5) güven çarpanını kullanır. Örtüşen yerel ve kalıcı sağlık cezalarından en güçlüsü alınır. Bu eşikler başlangıç parametreleridir.
4. Fiyat, bütçe ve sıfır ücret kontrolleri seçimin ardından tekrar uygulanır. Sağlayıcı hatası izinli tek bir alternatif çağrıya sebep olabilir. Ücretli modele otomatik yükseltme yoktur.

## Geçmiş sıkıştırma

NEXUS_PROMPT_COMPRESSION_V2 bağımsızdır ve false başlar. Sunucu uygun tekil Auto Chat isteklerinde mevcut smartContext tercihini uygular. Önceki hassasiyet ve yetki kontrolleri korunur. Proje, Gem, aktif bellek, belge bağlamı, araştırma, özel talimat, ses, karşılaştırma ve düzenleme senaryolarında mevcut algoritma kullanılır.

Yeni yol en az son 12 mesajı aynen tutar. Eski bölümde sayı, kod, URL, olumsuzluk ve belirli kısıt ifadeleri bulunursa bu aşamada orijinali korur. Diğer durumlarda aynı role ait birebir yinelenen eski alıntıları tekilleştirir. Uygunsa en güçlü eşleşmenin tam cümlesini seçer. Referans metni mevcut güvenilmeyen veri zarfına girer. Geçmiş kaydına yazılmaz. Uzun ve korunan bağlam daha önceki boyut engellerine takılabilir. Bu yöntem her dilde anlam korunmasını garanti etmez.
