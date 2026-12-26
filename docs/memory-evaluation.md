# Hafıza değerlendirmesi

Başlangıç 9aa6055. [Aynı 100 soruluk testin](research-evaluation.md) 35 hafıza görevi her sürümde aynı kodla puanlandı. Her örnekte iki sentetik kayıt vardır. Doğru metnin bulunmasını ve yanlış projeye ya da eski sürüme ait metnin hiç gelmemesini birlikte aradık.

| Görev | Önce | Sonra |
|---|---:|---:|
| İlgili projeden teknoloji getirme | 0/15 | 15/15 |
| Çelişkili iki sürümden güncel olanı seçme | 0/10 | 10/10 |
| Hosting sorgusunda doğru teknik terim ve gizli adın yokluğu | 0/10 | 10/10 |
| Mevcut rc3 hafıza örnekleri | 10/10 | 10/10 |
| Yerel recallCloudMemory p50 / p95 | 0,055 / 0,207 ms | 0,102 / 0,713 ms |

Yeni test özellikle eski davranışın zorlandığı iki benzer kayıt ve farklı projeye ait aynı terimler üzerine kuruldu. Önceki yöntemde doğru metinle birlikte ilgisiz kayıt gelmesi de başarısız sayılır. Birleşik görevde eski sürümde olmayan hosting dönüşümü için orijinal sorgu puanlandı. Sonuçlar gerçek kullanıcı havuzuna, genel doğal dil başarısına veya harici arama sağlayıcısına genellenemez.

Üç koşuda 35 × 10 × 3 yerel çağrı ölçüldü. Geri çağırma yavaşladı. Bu örneklemde 250 ms hedefinin altında kalırken Supabase okuması, ağ, büyük snapshot ve embedding gecikmeleri ölçüm dışında kaldı. Gerçek embedding maliyeti bilinmiyor. Hassas veriyi veya gerçek hesabı test girdisi olarak kullanmayın.

## İzolasyon testi

~~~sh
prefix="$(mktemp -d)"
npm install --ignore-scripts --no-audit --no-fund --prefix "$prefix" @electric-sql/pglite@0.6.4
node tests/memory-postgres-fixture.mjs "$prefix"
node --experimental-strip-types scripts/rc3-memory-benchmark.mjs
~~~

Test yalnız bellek içi PostgreSQL kullanır. Gerçek migration'ı boş, geçici bir şemada iki kurgu hesapla çalıştırır. RLS açık, doğrudan anon ve authenticated tablo okuması ve RPC yazması reddedildi. İki hesabın verisi ayrı kaldı. Aynı beklenen revizyonla iki başvurudan biri kazandı. Silme sonrası eski revizyon reddedildi. Bu senaryoda sızıntı ve yeniden görünme sayısı sıfır. PGlite tek bağlantıda istekleri sıralar. Bağımsız Supabase oturumlarında yarış testi, PostgREST, hizmet anahtarı politikaları ve tam migration geçmişi doğrulanmadı.

tests/advanced-memory.test.mjs, mevcut memory-access, memory-http, memory-refresh, memory-snapshot, memory-concept-ranker, learning-memory ve cloud-memory-recall testleriyle birlikte çalışır. Chromium ekran testinde elle ekleme, düzenleme, kaldırma, öneri, bulut onayı, temizleme ve yeniden yükleme kontrol edildi. Gerçek hesap veya uzak veritabanı kullanılmadı.

## Bağımsız PostgreSQL oturumları ve Redis

tests/retrieval-services.mjs iki ayrı PostgreSQL bağlantısını aynı hesap ve revizyon üzerinde kilit beklerken doğrular. Oturum doğrulaması sentetiktir. Gerçek memory-http kodu ve snapshot RPC'si çalışır. Eşzamanlı yazmalardan biri 200, diğeri 409 döndü. Temizleme ve PostgreSQL yeniden başlatması sonrası eski revizyonla geri yükleme 409 döndü. İkinci hesap değişmedi. Anon ve authenticated rollerinin doğrudan erişimi reddedildi.

Gerçek Redis üzerinde iki bağlantıdan aynı anda 50 istek gönderildi. Mevcut Lua sınırı 35 isteği kabul etti, 15'ini reddetti. Farklı hesap erişebildi. Ayrı mantıksal Redis veritabanında araştırma önbelleğinin hesap ayrımı, şifreli kayıt, TTL, bozuk kayıt ve kesinti davranışı geçti. Upstash REST taşıyıcısı yerine testte komutlar Unix soketine aktarılır. Üretim kimlik doğrulaması, Supabase PostgREST, uzak Redis veya TLS doğrulanmaz.

Linux x64 üzerinde aşağıdaki kurulum sadece geçici test dizini içindir. Bağımlılıkları uygulamaya eklemez.

~~~sh
prefix="$(mktemp -d)"
npm install --prefix "$prefix" --ignore-scripts --no-audit --no-fund @embedded-postgres/linux-x64@16.16.0-beta.19 pg@8.23.1 redis@5.12.5
node "$prefix/node_modules/@embedded-postgres/linux-x64/scripts/hydrate-symlinks.js"
python3 -m pip install --target "$prefix/python" --only-binary=:all: --no-deps redislite==6.2.912183
node --experimental-strip-types tests/retrieval-services.mjs "$prefix"
~~~

Test PostgreSQL 16.16 ve Redis 6.2.14 ile çalıştırıldı. İkinci argüman olarak yerel redis-server yolu da verilebilir. Hizmetler TCP dinlemez. Çalışma dizini test sonunda silinir.

## Ortak proje önekleri

9020bb7 sonrası ek testlerde Atlas, Atlas Blue ve Atlas Red aynı sentetik hesaba yerleştirildi. Sürüm geçmişi, gruplu silme kapsamı ve hosting teknolojileri tam proje etiketine göre ayrıldı. Tanınmayan Atlas Green için diğer kayıtların teknik terimleri aktarılmadı. Aynı karşılaştırmadaki hafıza p50 ve p95 süreleri [araştırma ölçümlerinde](research-evaluation.md) verildi.
