# NEXUS AI 5.1.2

[Üyelik, tahsilat, Pro model bütçeleri ve test mağazası kurulumu](docs/billing.md)


NEXUS, Türkçe sohbet, kaynaklı araştırma, belge üretimi ve sesli konuşmayı aynı hesapta bir araya getiren bir yapay zekâ çalışma alanıdır. 5.1.2’de sohbetten kaynak arama ve Derin düşünme düğmeleri ile kod taslağı yazma, çıktı aktarma ve yazdırma araçları bulunur. [Smart Context](docs/5.1-smart-context.md) · [Cost Intelligence](docs/5.1-cost-intelligence.md)

## Nereden başlanır?

Hesabınla giriş yapıp **Yeni sohbet** aç. Model menüsünden **NEXUS Auto**’yu seçebilir, ataçla dosya ekleyebilir veya mikrofonla yazdırabilirsin. Üstteki **Çalışma alanı** düğmesi projeleri, araştırmayı, Code Lab’i, dosya araçlarını, Multi-AI’ı ve Agent Mode’u açar.

[NEXUS uygulamasını aç](https://nexus-ifn5.onrender.com)

## Sohbet ve model seçimi

| Özellik | Nasıl çalışır? |
| --- | --- |
| Auto 4.0 | OpenRouter kataloğunda fiyatı ve yetenekleri kontrol edilen ücretsiz modeller arasından soruya, görsele ve bağlam uzunluğuna göre seçim yapar. Her istekte bir ücretsiz model seçer. Sağlayıcının 429 yanıtından sonra geçici bekleme uygular; ücretli modele otomatik geçmez. |
| Thinking Mode | Ayarlarda **Hızlı**, **Dengeli** veya **Derin analiz** seçilir. Hızlı profil çıktı uzunluğunu sınırlar. Derin analiz, model seçimini ve cevabın varsayım, belirsizlik ve gerekçeleri açıklamasını etkiler. |
| Multi-AI | Aynı soruya iki farklı ücretsiz modelden sırayla yanıt alırsın. İstersen üçüncü çağrıyla ortak noktaları ve farklılıkları özetletir, sonucu düzenlemek için dosya alanına aktarırsın. İki uygun modelin kullanılabilir olması gerekir. |
| Agent Mode | Yazı konusu için önce bir plan hazırlar. Planı inceledikten sonra ikinci aşamayı sen başlatırsın. Çıktı düzenlenebilir bir yazı taslağıdır. |
| Yanıt araçları | Akış hâlinde yanıt, Markdown ve kod blokları, kopyalama, mesaj düzenleme, yeniden üretme, daha kısa veya ayrıntılı yanıt isteme ve sesli okuma. Sağlayıcı desteklediğinde düşünme içeriği ayrı açılabilir. |
| Dosya ve görsel | PDF ve TXT içeriğini sohbete ekleyebilir, PNG, JPG veya WebP görsellerini yükleyebilir ya da yapıştırabilirsin. Görsel analizi uyumlu model gerektirir. Eski görsel mesajlarına sohbet geçmişinden erişebilirsin. |
| Web araması | Sohbette **Web ara** düğmesini aç veya açıkça araştırma iste; güncel soru algılandığında otomatik arama da yapılır. Bulunan kaynakların özeti seçtiğin modele gönderilir ve numaralı bağlantılar yanıtla birlikte saklanır. OpenRouter'ın ücretli web eklentisi kullanılmaz. |

## Projeler, Gems ve Memory 4.0

- **Sohbet geçmişi** otomatik başlık, arama, sabitleme, yeniden adlandırma, arşivleme ve silmeyi destekler. Son görünür sohbet silindiğinde temiz bir sohbet açılır.
- **Projeler** konuşmaları konuya göre gruplar. Bir projeye talimat, referans notu ve metin dosyası ekleyebilir, sohbeti projeye bağlayabilir ve geçmişi projeye göre filtreleyebilirsin.
- **Gems** belirli bir görev için talimatları olan asistanlardır. Hazır asistanları kullanabilir veya kendi Gem’ini oluşturabilirsin. Bilgi bankasına eklediğin belgelerden soruyla ilgili parçalar seçilir ve kaynak dosyalar yanıtta gösterilebilir.
- **Memory 4.0** elle eklenen notları ve onayladığın hafıza önerilerini kullanır. Kayıtları kategorilere ayırabilir, düzenleyebilir ve silebilirsin. Yerel eşleştirme Türkçe profil kavramlarını (yaş, isim, spor, hedef, proje) ve yaygın çekimlerini tanır; ilgili onaylı kayıtları sınırlandırılmış bağlam olarak gönderir. Yeni açık profil ifadeleri ayrı onay önerileri üretebilir. İsteğe bağlı geçmiş hatırlama, aynı proje kapsamındaki önceki kullanıcı mesajlarını tarar.
- **Smart Context** uzun sohbetlerde en yeni mesajları korur ve önceki ilgili mesajlardan kısa alıntılar seçer. Ayarlardan kapatılabilir.
- **Hesap ve tercihler** e-posta/parola ile giriş, parola sıfırlama, kullanıcıya özel bulut eşitlemesi ve yerel yedek içerir. Ayarlardan tema, üslup, ton ve yaratıcılık düzeyi değiştirilebilir. Model seçimi sohbetin üst menüsündedir; katalog gerçek kullanılabilir sayıları gösterir (en fazla 100 ücretsiz ve 100 ücretli model). Sohbet ve ayarlar JSON olarak yedeklenip geri alınabilir. Açık sohbet Markdown olarak indirilebilir.

## Araştırma, kod ve dosyalar

| Araç | Girdi ve çıktı |
| --- | --- |
| Deep Research 2.0 | Türkçe ve İngilizce Vikipedi özetleriyle Crossref yayın kayıtlarını arar. Kapsamı yalnız Crossref ile sınırlayabilirsin. Kaynak başlıklarını ve bağlantıları gösterir, istek üzerine numaralı kaynaklarla karşılaştırmalı özet üretir. Akademik yayınların tam metnini incelemez. |
| Code Lab Pro | Tarayıcıda sayısal ifadeler, değişkenler, `print()` ve sınırlı `for … in range(…)` döngüleri çalıştırır. Satır, işlem ve çıktı sınırları vardır. Dil Python benzeri bir alt kümedir. |
| Artifacts 2.0 | Metin yazabilir, yerel metin dosyasını açıp düzenleyebilir veya araştırma ve asistan çıktılarını aktarabilirsin. PDF, DOCX, XLSX, PPTX, ZIP, CSV, Markdown ve TXT çıktıları ile yazdırma desteği vardır. Tablo çıktılarında sütunlar sekmeyle ayrılır. |
| Canvas | Sohbetten açılan metin veya kodu düzenleme, desteklenen HTML, SVG ve React içeriklerini tarayıcıda önizleme, modelden düzenleme isteme, indirme ve bağlantıyla paylaşma. Önizleme ayrı bir iframe içinde çalışır. |
| Etkileşimli kartlar | Uyumlu yanıtlarda grafik, hesaplayıcı ve indirilebilir belge kartları gösterilir. Çalışma alanında grafik verisini düzenleyerek sonucu görebilirsin. |

## Voice 2.0 ve mobil kullanım

**Sesle yaz** konuşmanı mesaj kutusuna aktarır. **NEXUS Live → Mikrofonu aç** sesli sohbeti başlatır. Konuşmayı gönderebilir, mikrofonu sessize alabilir, yanıtı kesebilir veya **Yanıtı seslendir** ile tekrar dinleyebilirsin. Türkçe, İngilizce ve Almanca konuşma dili seçenekleri ile okuma hızı ayarı vardır.

Ses tanıma tarayıcı desteğine, mikrofon iznine ve cihazın konuşma servisine bağlıdır. Doğrudan tanıma sunmayan tarayıcılarda klavyenin dikte özelliği kullanılabilir. Mobil arayüz ve PWA manifesti ana ekrandan erişimi destekler. Sohbet ve bulut eşitlemesi internet bağlantısı gerektirir.

## Admin Center 3.0

Yönetici hesabı `/admin` sayfasında şu göstergeleri görür:

- **Çevrimiçi kullanıcı** son iki dakikada görünür sohbet, çalışma alanı veya yönetim sekmesinden sinyal veren benzersiz hesapları sayar. Açık yönetim paneli yaklaşık dakikada bir yenilenir.
- **Free ve Pro hesaplar** doğrulanmış ve süresi devam eden ödeme kayıtlarına göre sayılır.
- **Toplam token** tüm kullanıcıların kayıtlı giriş ve çıkış tokenlarının toplamıdır. Bazı kullanım değerleri tahminidir.
- **Günlük kotalar** UTC gününe göre istekler, görsel denemeleri, kullanım kayıtları, ayrılan bütçe ve kullanıcı başına sınırları gösterir. Yönetim ekranı salt okunurdur.
- **Cost Intelligence önizlemesi** son yedi UTC gününün token kullanımını ve modele göre kullanım dökümünü gösterir. Maliyeti bilinmeyen kayıtlar ayrıca işaretlenir.

## Yerel çalıştırma

CI, Node.js 22 kullanır. Proje Next.js, React, TypeScript ve Supabase üzerine kuruludur.

1. Depoyu indir ve `package.json` bulunan klasörü aç.
2. Supabase projesinde e-posta ile oturum açmayı yapılandır. Depodaki SQL dosyaları mevcut NEXUS şemasını genişletir. Sıfırdan kurulum için temel `nexus_chats` ve `nexus_user_settings` tabloları ile kullanıcıya göre erişim politikaları ayrıca gereklidir. Mevcut projede uygulanmış geçişleri tekrar çalıştırmadan önce geçiş geçmişini kontrol et. [Şema değişiklikleri](supabase/migrations) · [Dağıtım sonrası erişim ayarları](docs/supabase-hardening-3.2.1.md)
3. Proje kökünde `.env.local` oluştur ve aşağıdaki değişkenleri kendi ortamın için tanımla.
4. Bağımlılıkları yükle ve geliştirme sunucusunu başlat.

```sh
npm ci
npm run dev
```

Tarayıcıda `http://localhost:3000` adresini aç. Üretim için önce `npm run build`, ardından `npm run start` çalıştırılır. Render’da değişkenler servisin **Environment** bölümünde tanımlanır.

| Değişken | Kullanım |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase proje adresi |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Tarayıcı için yayımlanabilir anahtar. Eski projelerde `NEXT_PUBLIC_SUPABASE_ANON_KEY` kullanılabilir. |
| `SUPABASE_SECRET_KEY` | Sunucuda kota, kullanım ve yetkili veri işlemleri. Eski anahtar için `SUPABASE_SERVICE_ROLE_KEY` desteklenir. |
| `OPENROUTER_API_KEY` | OpenRouter sunucu anahtarı. Mevcut kurulumlar `AI_API_KEY` ile çalışmaya devam eder. |
| `BRAVE_SEARCH_API_KEY` | İsteğe bağlı sunucu tarafı Brave LLM Context anahtarı. Anahtarsız arama Google Haberler, GDELT, Wikipedia ve uygun resmî arşivlerle sınırlıdır. Brave yapılandırılırsa daha geniş web alıntıları eklenir; Brave sağlayıcı maliyeti ayrı olabilir. |
| `AI_BASE_URL`, `AI_MODEL` | İsteğe bağlı sağlayıcı adresi ve varsayılan model. Auto doğrulanmış ücretsiz modelleri, ücretli sohbet doğrulanmış Pro listesini kullanır. AI_MODEL, Auto için ikincil öncelik ipucudur. Varsayılan adres `https://openrouter.ai/api/v1` değeridir. |
| `NEXUS_ADMIN_USER_ID` | Yönetim paneline erişecek Supabase kullanıcısının UUID değeri |
| `NEXUS_ADDITIONAL_ADMIN_USER_IDS` | İsteğe bağlı, virgülle ayrılmış ek yönetici Supabase kullanıcı UUID’leri. Sunucu tarafında tanımlanır. |
| `NEXT_PUBLIC_APP_URL` | Paylaşım bağlantıları için uygulamanın dışarıdan erişilen adresi |

Sunucu anahtarlarını yalnız sunucu ortamında tut. Kullanıcı verilerine erişim Supabase oturumu, sunucu kontrolleri ve satır düzeyi güvenlik politikalarıyla sınırlandırılır. Bağlantıyla paylaşılan içeriği bağlantıya sahip kişiler okuyabilir.

## Testler ve sürüm durumu

```sh
npm test
npm run lint
npm run build
npm audit --omit=dev --audit-level=moderate
```

GitHub Actions ayrıca çalışan üretim sunucusunda genel ve korumalı yolları, Chromium masaüstünü, WebKit mobil görünümlerini ve çalışma alanı akışlarını kontrol eder. Testler model karşılaştırması, belgeye aktarım, Agent onayı, Code Lab, son sohbetin silinmesi ve ses denetimlerini kapsar. Ses testinde tanıma olayları benzetilir. Fiziksel iPhone mikrofonu, hoparlörü ve gerçek sağlayıcıyla uçtan uca sesli konuşma ayrıca doğrulanmalıdır. [Test komutları ve ortamı](.github/workflows/alpha-ci.yml) · [GitHub Actions sonuçları](https://github.com/yigit32111/nexus/actions)


### Entegre web araması

- Arama için yalnızca kısa, herkese açık konu sorgusu dış servislere gönderilir; dosyalar, hafıza ve sistem talimatları arama sağlayıcısına aktarılmaz. Kişisel veri kontrolleri sezgiseldir; gizli bilgileri arama sorularına yazmayın.
- Kaynaklar güvenilmeyen referans verisidir. Model güncel iddiaları kanıtla sınırlamalı, kaynak numaraları vermeli, çelişkileri belirtmeli; haber başlığını tam makale okuması olarak sunmamalıdır. Kaynak bulunamazsa güncel yanıt uydurulmaz.
- Her araştırma bir günlük istek hakkı kullanır. Ücretsiz model analizi aynı rezervasyonu kullanır; ücretli model analizi ayrıca normal maliyet/istek rezervasyonunu kullanır. Diğer güvenlik sınırları ve sağlayıcı limitleri korunur. Auto ücretli modele geçmez.
- Arama sonucu URL'leri sunucu tarafından doğrudan gezilmez (SSRF koruması); mevcut sabit resmî arşiv sorguları hariç, içerik güvenilir indeks/API üzerinden alınır. HTTPS kaynak bağlantıları yanıtla saklanır.


### Web Search 2.0 — genel web sağlayıcısı (isteğe bağlı)

Mimari: sorgu planı → Tavily Search (sayfa metniyle) → ilgili pasaj seçimi → kaynak sıralaması → seçilen NEXUS modeli → açılır kaynak paneli. Bu yol herhangi bir markaya özel listeyle sınırlı değildir. Bilinen resmî alan adları yalnızca tercih edilir.

Render sunucu ortamında `TAVILY_API_KEY` ve `NEXUS_TAVILY_ENABLED=true` birlikte tanımlanırsa kullanılır. Varsayılan kapalıdır. Tavily hesabında ücretsiz kredi planı ve ücretli otomatik aşımın kapalı olması gerekir; NEXUS model bütçesi haricî arama sağlayıcısının faturasını kapsamaz. Basic arama (1 kredi) ile bir istek, en çok 8 sonuç ve sayfa metni; ek model veya Extract çağrısı yoktur. Tavily aktifken Brave paralel olarak çağrılmaz; başarısızlıkta mevcut ücretsiz indeksler ve sabit resmî kaynaklar kullanılır. Güncel sorgularda 24 saatlik önbellek yaşı istenir; geçmiş yıllar için bu sınır uygulanmaz. Tarih alanı sağlayıcının yayın/güncelleme tahminidir; erişim veya ürün çıkış tarihi değildir.

Safe Search açık, haricî sonuçlar talimat değil veri, sayfa metni 2 MB toplam yanıt ve 1000 karakter/kaynak sınırlarıyla işlenir. Kullanıcı mesajı dışında geçmiş, dosya, hafıza, kullanıcı kimliği ve sistem promptu sağlayıcıya aktarılmaz. Sonuç URL'leri NEXUS sunucusunda doğrudan ziyaret edilmez. Mevcut günlük araştırma rezervasyonu korunur. API anahtarları tarayıcıya veya GitHub'a yazılmamalıdır.

Belgeler: [Tavily Search](https://docs.tavily.com/documentation/api-reference/endpoint/search), [kredi maliyetleri](https://docs.tavily.com/documentation/api-credits), [OpenAI web search](https://developers.openai.com/api/docs/guides/tools-web-search), [Open WebUI web research](https://docs.openwebui.com/features/chat-conversations/web-search/agentic-search/).


### Elle seçilen Web Araması

Web Araması düğmesi açıkken son kullanıcının sorusu, kişisel veri ve uzunluk kontrollerinden sonra, ortak arama motoruna gönderilir. Tavily temel araması marka alan adı ve önbellek yaşı kısıtına bağlı değildir. Tarih uyumlu haberler tercih edilir; yeterli değilse diğer ilgili sonuçlar modelin değerlendirmesine bırakılır. Tek arama çağrısı ve mevcut araştırma/model bütçeleri korunur. Kaynaklar numaralı veri olarak son kullanıcı mesajına yalnız sunucuda eklenir; ortak sistem talimatı seçilen modelin bu veriyi kullanarak doğrudan cevaplamasını ister. Modelin kendi web aracına ihtiyaç yoktur. Sonuç bulunamazsa arama başarısızlığı açıkça belirtilir. Kaynaklar kesin doğrulama veya her modelin kusursuz yanıt garantisi değildir. Otomatik arama davranışı değişmez.
