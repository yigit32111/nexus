# Hafıza mimarisi

## Verinin sınırları

| Katman | Kaynak ve kullanım |
|---|---|
| L1 çalışma | Aktif istek, son tam turlar, görev durumu ve geçici istemci durumu |
| L2 olay | İzinli geçmiş geri çağırma ve tarihsel proje sürümleri |
| L3 anlam | Profil, hedef ve onaylanmış tercihler |
| L4 proje | Proje erişimi sunucuda denetlenen notlar ve Proje kategorisindeki isimli kayıtlar |
| L5 yöntem | Tercih kategorisindeki çalışma ve çıktı tercihleri |

Katmanlar mantıksal görünümlerdir. Otomatik proje özeti ya da her görev için ayrı kalıcı olay kaydı üretilmez. Kullanıcı tercihleri sistem yetkisi vermez. Model ve web çıktısı, otomatik kullanıcı onayı olarak kabul edilmez.

## Okuma yolları

- app/ChatWorkspace.tsx ve lib/chat/chat-request.ts açık sohbeti ve tercihleri hazırlar. Yerel adaylar scopedMemories ve recallCandidates üzerinden geçer. memoryMode kapalıyken veya proje sohbetinde kişisel hafıza yükü gönderilmez. Hesap ve sohbet anahtarlı sekme tercihi hatırlamayı ve önerileri duraklatır. Bu tercih sohbet geçmişini silmez, geçmişin kaydedilmesini engellemez.
- lib/chat/server/context.ts koşulları sağlandığında lib/chat/memory-service.ts içindeki cloudRecall, doğrulanmış hesap için revision ve records okur. İki saniyelik okuma sınırı vardır. recallCloudMemory önce snapshot yapısını doğrular. Ardından scopedMemories, recallCandidates ve rankCloudMemory devreye girer. Web, belge, proje, Gem, karşılaştırma ve canlı ses bağlamlarında cloud recall kapalıdır.
- Kullanıcının ayrıca seçtiği eski hybridRecall yolu üç saniyelik ortak bütçeyle hesap tercihlerini denetler. Yalnız mevcut sahip yetkisi, sağlayıcı ayarları ve rezervasyon geçerse semanticMemory kullanılır. Adaylar kayıtlı onaylı satırlar ile görünür satırların kesişimidir. Başarısızlıkta sözcük tabanlı seçim korunur. Bulut snapshot okuması bu ücretli çağrıyı kendiliğinden başlatmaz.
- Vektör yolu benzerlik, sözcük, proje, önem, yakınlık ve güven için %35/20/15/10/10/10 uygular. Önem ve güven, kategori ve onaydan türetilen yaklaşık değerlerdir. Yerel ranker kimlik, kavram, terim nadirliği, Türkçe normalizasyon, sınırlı yazım toleransı ve zaman sinyallerini kullanır. En çok sekiz satır ve 2.200 UTF-8 baytı seçer. Tanınan proje adı kapsam eşlemesidir, erişim yetkisi değildir. project-label.ts tırnak, ayraç, sürüm veya proje belirteciyle ayrılan çok sözcüklü adlarda en uzun eşleşmeyi seçer. Örneğin Atlas Blue ve Atlas Red sürümleri, silme grupları ve hosting terimleri ayrı tutulur. Serbest anlatımdaki belirsiz adlarda eşleşme yine hatalı olabilir. Bu mantık erişim yetkisi sağlamaz.

## Yazma, çelişki ve silme

Hafıza yönetimi için SettingsModal, MemorySettings ve ayrı MemoryCloudPreview kullanılır. Yerel kayıtlar aranabilir, kategoriyle süzülebilir, sabitlenebilir ve JSON olarak dışa aktarılabilir. Sabitleme bir görünüm tercihidir. Bulut kopyalama açık onay ister. Otomatik adaylar yalnız kullanıcının metninden ve mevcut öğrenme tercihleriyle oluşturulur. Hassasiyet filtresi örüntü tabanlıdır. Her dildeki özel bilgiyi yakalaması garanti edilmez.

memoryConflicts isim ve yaş çakışmalarında kullanıcı düzeltmesi bekler. memoryTimeline onay, göreli süre ve basit proje sürümü kalıplarından PENDING, EXPIRED, SUPERSEDED ve ACTIVE durumlarını türetir. En son onaylı sürüm geçerlidir. Eş zamanlı farklı sürümler gizlenir. Tarihsel sorular önceki sürümlere erişebilir. Bir öneri onaylanmadan geçerli sürümün yerine geçmez. Zaman bilgisi kayıt oluşturma zamanıdır. Düzenleme geçmişi ayrı bir günlük değildir.

Unutma ve güncelleme ifadeleri yönetim ekranını açar. Silme hedefini kullanıcı seçer. Güncel sürümün kaldırılmasında eski sürümlerin yeniden etkinleşmesini önlemek için ilgili grup ayrıca onaylanır. Bulut ve yerel kopyalar ayrı tutulur. Silme, seçilen depodan fiziksel çıkarma işlemidir. Otomatik kalıcı embedding deposu yoktur. Eski sohbetler, sonradan yeniden içe aktarılan dosyalar ve diğer cihazdaki yerel kopyalar için küresel unutma garantisi yoktur.

## Supabase

app/api/memory/route.ts, memory-http ile doğrulanmış oturumdan alınan kullanıcıyı kullanır. memory-access dağıtım izni ve beklenen hesap eşleşmesini kontrol eder. NEXUS_DURABLE_MEMORY_ENABLED ve mevcut canary kuralları değişmedi. İstemcinin hesap alanı bir yetki kaynağı değildir.

20261203172424_nexus_70_alpha4_memory_snapshots.sql kullanıcı başına tek revision, records ve updated_at saklar. RLS açık, doğrudan tablo ve RPC yetkileri anon ve authenticated rollerinden alınmıştır. Service role RLS'yi aşabildiği için sunucunun kullanıcı filtresi gereklidir. nexus_memory_snapshot_write beklenen revizyonu karşılaştırır. Temizlenen kayıt pozitif revizyonla boş kalır. memory-refresh daha eski okuma sonuçlarını reddeder.

Mevcut sözleşme 100 satır, kayıt başına 240 karakter ve yalnız id, text, category, approved, createdAt alanlarına izin verir. Yeni migration, pgvector, kalıcı DELETED durumu, kaynak mesaj kimliği ve alan başına geçmiş eklenmedi. Yeni alanlar yazma RPC'siyle birlikte sürümlenmeden gönderilmemelidir. Yetkili staging üzerinden geri yükleme ve iki hesaplı test yapılmadan üretime geçilmemelidir.

## 7.4 cihazlar arası tutarlılık

- Tercihler kullanıcı kimliği ve okunan tam PostgreSQL `updated_at` değeri ile koşullu yazılır. Yeni satır yalnızca eklenir. Çakışmada istemci son sürümü okur, birbirinden bağımsız alanları birleştirir ve en fazla bir koşullu yazma daha dener. İki hafıza dizisi birleştirilmez. Silme ve izin iptali önceliklidir. Eşzamanlı düzenleme varsa kullanıcıya diğer cihazın değişikliği bildirilir.
- Okunamayan ayarlardan onay veya kayıt yüklenmez. Görünürlük, odak ve ağ geri dönüşünde kayıt yeniden denetlenir. Sunucu kişisel hafızaya ihtiyaç duyulduğunda oturumun güncel ayarlarını kontrol eder. Öneriler ve normalleştirilmiş onaylı satırlar ayrı kalır. Tarayıcı yalnızca sunucudaki onay kapsamını daraltabilir.
- Duraklatılan turlardaki `memoryExcluded` alanı eski sohbetlerden türetilen bağlamı engeller. Onaylı kayıt silinince veya değişince `memoryForgetBefore` sınırı önceki geçmiş geri çağırımını ve eski özeti durdurur. Kayıt içeriği bu sınırda tutulmaz. İstemci saati ve eski sürüm istemcilerinin işaretlemediği mesajlar bu mekanizmanın sınırlarıdır.
- Seçili sohbetin son kullanıcı mesajları olağan konuşma bağlamıdır. Ayarın kapatılması sohbet geçmişini, kullanıcının proje notlarını veya ayrı bir depodaki kopyaları silmez. İstemci hesabı değiştiğinde geçerli profil, yetkiler ve işlem durumu temizlenir. Başka hesaba ait depolama anahtarları okunmaz.
- Geri dönüş için bu fazın kodunu geri alın. Yeni isteğe bağlı JSON alanları eski istemcilerce yok sayılır. Okuma hatasında ya da çakışmada eski bir yedeği sunucuya zorla yazmayın. Eski istemcilerde koşullu yazma ve unutma sınırı uygulanmadığından geri dönüş öncesinde düzenlemeyi durdurun.
