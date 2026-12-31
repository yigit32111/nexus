# Supabase Preview ve Virginia

## Hangi proje?

Canlı Render servisi `nexus-ifn5.onrender.com`, Supabase [nexus-virginia](https://supabase.com/dashboard/project/dwefcxezgdhbuvuvxjjj/settings/integrations) (us-east-1) kullanır. Render ortam değişkeni ile Supabase GitHub entegrasyonu ayrı yapılandırılır. [GitHub entegrasyonunda](https://supabase.com/docs/guides/deployment/branching/github-integration) depo `yigit32111/nexus`, kök `.`, üretim dalı `main` olmalı. Otomatik üretim migration'ını kapalı tutun. Ücretli geçici dal açmak bu denetim için gerekli değildir.

31 Aralık 2026 08.34 UTC'de `2ec378b` için Supabase Preview Tokyo'yu hedefledi. Tokyo'nun 33 sürümüyle Virginia'nın 14 sürümü farklı olduğundan uzak sürümler yerelde bulunamadı. Aynı gün 10.55 UTC'de Virginia üzerinde `main` bağlantısı oluştu. Supabase dal durumu `FUNCTIONS_DEPLOYED` ve proje sağlıklıydı. Geçmiş GitHub sonuçları bağlantı değişince yenilenmez. Eski hedefte migration onarımı, sıfırlama veya veri silme yapmayın.

## Yeni kontrolü doğrulama

Node 22 ve yetkili GitHub CLI ile kontrol edilecek commit'i yerelde açın. `npm run check:supabase -- "$(git rev-parse HEAD)"` yerel SQL dosyalarını, ardından bu commit'in GitHub App sonucunu denetler. Parametresiz komut GitHub'daki güncel main sonucuna bakar. Yerel SQL doğrulaması her zaman diskteki depoyu kullanır.

- `OK` için Supabase uygulamasının aynı commit'teki tüm Preview sonuçları Virginia'ya gitmeli ve başarılı olmalı.
- `PROJECT_MISMATCH` görülürse ilgili commit'in zamanını ve GitHub'daki Details bağlantısını kontrol edin. Yeni kayıtta Tokyo varsa yalnızca eski depo eşlemesini kaldırın.
- `VIRGINIA_BRANCHING_DISABLED` uygulamanın Virginia'yı hedeflediğini ve PR başına geçici dal oluşturmanın kapalı olduğunu doğrular. Komut sıfır dışı kodla çıkar. [PR #470](https://github.com/yigit32111/nexus/pull/470) üzerinde bu durum görüldü. GitHub Actions içindeki `verified-cache` işi ayrıca izole PostgreSQL 17 üzerinde şemayı ve geri yüklemeyi sınar.
- `VIRGINIA_BRANCH_UNLINKED` yeni bir commit için geçici veritabanı dalı bulunmadığını belirtir. PR açılışında dallar kapalıysa sonraki push olayında bu sonuç görülebilir. Bu da bir atlamadır. Üretim main bağlantısını değiştirmeyin.
- `NOT_PASSED` sürmekte olan, atlanan veya başarısız denetimdir. `UNKNOWN` eksik sonuç veya erişim sorunu olabilir. Otomatik preview dalı kapalıysa PR için kontrol oluşmayabilir. Bu durumlar başarılı sonuç sayılmaz.

## Migration geçmişi

CI'daki `node scripts/audit-migrations.mjs`, ağ erişimi olmadan sürüm, ad ve SQL özetini [Virginia kayıtları](../../scripts/virginia-history.json) ile karşılaştırır. Gerçek veritabanı değişikliklerini anlık izlemez. Sonraki migration'lar mevcut sıranın sonuna eklenir. Uygulanmış SQL'e düzeltme gerekiyorsa yeni sürüm oluşturun.

Yeni bir sürüm uygulandıktan sonra yalnızca Virginia'da aşağıdaki salt okunur sorguyla kayıtları doğrulayın. Kaydedilen SQL'in tamamını veya sırları depoya koymayın.

```sql
select version, name,
  encode(sha256(convert_to(btrim(replace(array_to_string(statements, E'\n'),
    E'\r\n', E'\n'), E' \r\n\t'), 'UTF8')), 'hex') as digest
from supabase_migrations.schema_migrations
order by version;
```

İlk on dosya satır sonları ve dış boşluklar dışında doğrudan eşleşir. Son dört dağıtımda dış işlem komutları kayda girmemiştir. Üçünde ek kilit süresi ve PostgREST yenileme komutları vardır. [Karşılaştırıcı](../../scripts/virginia-history.mjs) yalnızca ilgili sürümler için bu farkları yeniden oluşturur. Yeni satırı ancak bağımsız karşılaştırma ve inceleme sonrasında ekleyin. Fark çıktığında dosya özetini körlemesine yenilemeyin.

Render üretim derlemesi Virginia dışındaki URL'yi reddeder. İzole test başlatıcısı hem Virginia hem Tokyo proje kimliğini reddeder. Migration yükleme ve geri yükleme denemeleri yalnızca geçici pgvector/PostgreSQL 17 ortamında çalışır.
