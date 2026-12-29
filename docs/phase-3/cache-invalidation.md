# Tutarlılık ve eşzamanlılık

Yazma işleminde eski kayıt arşivlenir ve version artar. Politika değişimi epoch yeniler. Her okuma, L1 ve L2 dahil, DB head ile başlar ve başarılı aday için yeniden kontrol eder. Eski kopyalar TTL sonunda tahliye edilir. Süre kısaltması başlıkta hemen uygulanır. Uzatma eski süresi geçmiş kaydı diriltmez. Devam eden teslimatlar geri alınamaz.

Single-flight aynı sürümdeki bilgi okumasını birleştirir. 256 aktif uçuş üst sınırı, Redis NX PX 500 kilidi ve 35 ms sonra tek okuma tekrarı uygulanır. Kilit zamanla düşer. Yarışta birden çok DB okuması mümkündür. AI üretimleri veya faturalar birleştirilmez. Hatalar negatif yanıt olarak saklanmaz.

Redis 45 ms iptal ve 10 saniye devre kesici, vektör hatası 15 saniye bekleme, başlık ve vektör yolunda 450 ms bütçe uygulanır. L0 veri okuma ve metriklerin ayrı zaman aşımı vardır. DB yoksa L4 devralır.
