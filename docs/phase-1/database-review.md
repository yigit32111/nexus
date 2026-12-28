# Supabase incelemesi

Sadece katalog ve bucket sayıları okundu. Kullanıcı satırı, nesne içeriği veya kimlik bilgisi alınmadı. Staging INACTIVE. Proje sahibi canlı bağlantıyı nexus-virginia olarak doğruladı. Bu projede 13 politikanın tamamı authenticated rolünde ve auth.uid() referansı içeriyor. Sohbet için dört CRUD politikası, proje ve Gem belgeleri için ALL mevcut. Bu metin kontrolü tüm yetki kombinasyonlarını kanıtlamaz.

|public şeması|Tablo / RLS açık|Politika|İndeks|FK|UNIQUE kısıtı|Rutin|Kullanıcı trigger|Özel / açık bucket|vector|
|---|---|---:|---:|---:|---:|---:|---:|---|---|
|nexus ai|35/35|13|57|39|4|49|0|1/0|var|
|nexus-virginia|37/37|13|66|43|4|51|0|1/0|var|

pg_class, pg_policies, pg_indexes, pg_constraint, pg_proc, pg_trigger, pg_extension ve storage.buckets kullanıldı. UNIQUE sayısına PK dahil değil. RLS etkinliği her tablonun istemciye açık olduğunu göstermez. service_role RLS dışındadır, RPC yetkisi ve sahiplik birlikte değerlendirilmeli. nexus_work_jobs ile nexus_chat_turns yalnız Virginia projesinde bulundu. docs/database altındaki üç SQL bağımsız kurulum adımı. 30 migration, ayrıca setup ve manual dosyaları mevcut. audit-migrations isim denetimi geçti. 20261124_nexus_21_chat_metadata.sql ve supabasemigrations20261126200000_nexus_32_features.sql için tarihçe karşılaştırması gerekli. Uygulanmış migration yeniden adlandırılmamalı.

|Alan|Güvence ve kalan doğrulama|
|---|---|
|nexus_chats, nexus_projects|cloud-history user_id ve project_id taşır. chat sahibini request header ve oturumla eşleştirir. İki gerçek hesapla çapraz okuma denenmedi.|
|nexus_memory_snapshots, nexus_canvas_snapshots|snapshot-service-grants ve memory-snapshot izole testleri, eski sürüm çakışmaları ve servis yetkileri.|
|nexus_gem_docs ve v4 vektörleri|oturumlu belge yolu, kapsam filtreleri, knowledge-jobs claim testleri. Canlı arama planı alınmadı.|
|nexus_image_storage_assets|özel bucket, hesap ve asset UUID yolu, rezervasyon ve silme testi. 20 yarışta 14 kabul ve 6 ret.|
|credit_wallets, credit_reservations, gift_pro|kullanıcı ve request ID, tekrar ve bakiye sınırı. billing-ledger ve gift-pro SQL testleri geçti.|
|work_jobs|izole PostgreSQL üzerinde iki eşzamanlı claim sonucu bir kabul. Dispatch ve checkpoint testleri geçti.|

Backup yaşı, PITR, saklama süresi, gerçek yetim veya tekrarlı satırlar ve yavaş sorgular doğrulanmadı. Geri yüklemeyi izole projede sınayın, FK ve sahiplik ihlallerini yalnız toplu sayımla doğrulayın, pg_stat_statements üzerinden yüksek toplam süreli sorgulara sentetik EXPLAIN uygulayın. Canlı Virginia projesinde iki tablo da mevcut. Diğer projenin farkı üretim hatası sayılmadı. Yeni DDL uygulanmadı.
