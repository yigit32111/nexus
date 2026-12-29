# PostgreSQL 17 ve pgvector

20261228212000_nexus_global_cache.sql tek işlemde beş RLS tablosu oluşturur. nexus_cache_entries dil ve niyet tekilliği, onay, TTL, kaynak, alternatifler ve vector(32) içerir. nexus_cache_versions önceki sürüm anlık görüntülerini saklar. nexus_cache_policies tekil dağıtım izni ve kategori TTL değerleri içerir. nexus_cache_feedback ayrı hesap FK ve sürüm tekilliği taşır. nexus_cache_metrics kullanıcıdan bağımsızdır. Sayaçlar olaylardan türetilir.

PostgREST üzerinden yalnız service_role. PUBLIC, anon ve authenticated erişimi geri alınır. Oy RPC kayıt kilidi altında işlem yapar. auth.users yaş/doğrulama kontrolü için sabit arama yollu definer işlevi yalnız servis rolüne açıktır. Diğer işlemler invoker. Özel belge tabloları ve kredi defteri değişmez.

Bakım için yetkili zamanlayıcıdan nexus_cache_cleanup() çağrısı 500 süresi dolmuş kayıt, 5000 eski olay (30 gün) ve 1000 eski oy (90 gün) işler. Zamanlayıcı kurulmadı. Sürüm geçmişi inceleme amacıyla tutulur. Üretim öncesi saklama süresini belirleyin. Rollback için genel izni kapatın, eski uygulamaya dönün, yeni tabloları erişime kapalı bırakın. Paylaşılan vector eklentisini kaldırmayın. İzole testler tests/global-cache.sql içinde transaction rollback kullanır.
