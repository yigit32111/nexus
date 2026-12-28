# Uygulama ve istek yaşam döngüsü

Next App Router ve React istemcisi, SSR oturumu, Node route servisleri ve Postgres RPC katmanı kullanılıyor. app/ChatWorkspace.tsx oturum, görünüm ve eylemleri birleştiriyor. lib/chat/use-chat-history.ts bulut ve yerel geçmişi, use-composer-drafts taslağı, use-workspace-turns devam eden işi yönetiyor. types/nexus.ts ürün tiplerini taşıyor. LiveVoiceModal, CanvasPanel, WorkPanel, GemModal ve SettingsModal dinamik. Ağ kesintisinde history-writer, recovery ve hesap kapsamlı taslaklar devrede.

## Chat akışı

1. Composer → workspace-send → chat-request → POST /api/chat. Sunucu requestId üretir. lib/chat/server/validation getUser ve hesap eşleşmesini, hız sınırını, JSON gövdesini (24 MiB), Work iznini ve ek sayısını kontrol eder. request-history en fazla 50 girdinin son 32 metnini kullanıcı veya asistan rolüyle alır.
2. planning ve context kullanıcı niyetine göre planlama, proje, Gem belgeleri, onaylı hafıza, web kanıtı ve sistem talimatını hazırlar. Hafıza izni validation sırasında alınır. Araştırma ve planlama, son model çağrısından ayrı bütçe ve süre olarak izlenmeli.
3. access açık model tercihini doğrulanmış katalogla karşılaştırır. Pro, yönetici, hediye veya onaylı ek bakiye ayrı yollardır. routing bağlamı, tahmini girdiyi, çıktı tavanını ve model sağlığını uygular. model-router Auto için yalnız ücretsiz havuzu kullanır. Katalog yoksa 503. paidChoice=false iken inference sıfır fiyat tavanını tekrar doğrular.
4. inference uygun hesap önbelleğini kontrol eder. İsabet kota tüketir, sağlayıcı tokenı tüketmez. Aksi halde rezervasyon ve iptal kontrolü dispatch öncesindedir. provider-request yönlendirmeyi reddeder. Normal kısa stream başlık sınırı 20 sn, uygun hızlı yedekli durumda 10 sn. Gövde süreleri 120/240/480 sn ve kalan iş süresiyle sınırlı. Auto için yalnız akış başlamadan farklı, sıfır rezervasyonlu tek alternatif. Hesap 429 veya ücretli istekte bu tekrar yok.
5. response SSE veya JSON sonucunu sınıflandırır. completion-policy ilk modelden farklı, eksik, maliyeti belirsiz veya kesilmiş cevabı saklamaz. İstemci response-transport ve stream-batcher ile güncellemeleri birleştirir. Ücretli aktarım istemci ayrıldıktan sonra maliyeti öğrenmek için kendi süresiyle devam edebilir. completion-ledger gerçek maliyeti işler. persistence kullanımı kaydeder, sohbet yazımı ayrı geçmiş akışındadır.

## Bakım kararları

Tekrarlanan katalog ve Redis JSON okuma kodu bounded-json.ts içine taşındı. Boyut, UTF-8, iptal ve kilit tek yerde. Şema ve hata davranışı çağıranda. workspace-projection.ts metin akışında gereksiz dizi tahsisini kaldırıyor. React güncelleme sayısı ile tahsis sayısı ayrı ölçülmeli. Geniş bileşenleri topluca taşımak yerine oturum ve hesap geçişi sınırları korundu.

Kaynak alt kümesinde 71 useEffect( ve 146 any sözcük eşleşmesi var. Bunlar AST üzerinden kesin tip ihlali sayısı değildir. Öncelik request-guard JsonResult ve validation SafeMessage tipleri. ChatWorkspace içindeki modal ve eylem prop zincirlerini önce davranış testiyle daraltın. interface-language.ts 877 satır sözlük, satır sayısı tek başına bölme gerekçesi değil. Desktop için saf tip, transport ve karar fonksiyonları paylaşılabilir. next/server, process.env ve service-role kodu sunucuda kalmalı.
