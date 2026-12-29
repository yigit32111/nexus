# Kavram eşleştirme

concept-1 öğrenilmiş genel amaçlı dil modeli değildir. Denetlenebilir 32 bileşenli yerel kodlama kategori, ülke/kavram, işlem ve sıralı iki işlenenin bitlerini taşır. Dil, sıra, niyet ve kanonik yanıt ayrıca karşılaştırılır. TR ve EN aynı kavram uzayında, ayrı cevaplarla tutulur. Tanınmayan cümleler vektör servisine gitmez.

Önce kanonik ve onaylı alternatifleri kontrol edin. Ardından isteğe bağlı HNSW cosine sıralaması en fazla 5 aday getirir. Eşik en az 0,98. 0,95–0,98 dâhil daha düşük adaylar otomatik sunulmaz. Eşik yalnız ek kapıdır. Aynı vektör skoru, farklı ülke, sayı, olumsuzluk, format veya derinlik için yeterli değildir. Belirsizlik ve index kaçırması L4'e gider.

Eşik ve kapsama doğal sorgu kalibrasyonu bekliyor. [Sentetik ölçümler](performance-benchmark.md). Yeni sürümde katalog, model filtresi, cache şeması ve DB head filtresini birlikte değiştirin. Eski sürümü yeni kolonlarla karıştırmayın.
