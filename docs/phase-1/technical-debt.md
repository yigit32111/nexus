# Bulgu kaydı

P0 kritik, P1 yüksek, P2 orta, P3 düşük. 10 kayıt, 3 giderildi, 1 üretimde doğrulanarak kapatıldı, 6 açık. Doğrulanmış P0 yok. Açık kalemler için operasyon veya ayrı kabul çalışması gerekiyor.

|ID|Önem|Dosya veya alan|Kök neden ve etki|İşlem|Kanıt|Durum|
|---|---|---|---|---|---|---|
|D01|P1|lib/core/cache-rest-response.ts|reader.read sırasında sinyal kontrol edilmiyordu, duraklayan cache cevabı sohbeti bekletebilir|bounded-json ile katalog ve Redis okuyucusu birleştirildi, boyut ve abort kontrolü|önce bekleyen Promise, sonra 21/21|giderildi|
|D02|P2|lib/chat/workspace-projection.ts|değişiklik yokken map her akışta yeni dizi ayırıyor|ilk URL değişiminde bir kez kopyala|5000 satır testi ve 100→12 ms|giderildi|
|D03|P3|.github/workflows/sdk-ci.yml|eski PR çalışmaları ve tekrarlı indirmeler dakika tüketiyor|yalnız eski PR koşularını iptal, npm cache|SDK yerel geçti, dakika farkı ölçülmedi|giderildi|
|D04|P1|docs/database|iki projede iş ve tur şeması farklı, yanlış hedefte görev kurtarılamaz|canlı Virginia bilgisi ve iki tablo doğrulandı|to_regclass ve izole claim|üretimde kapalı|
|D05|P1|GitHub main|protected=false, zorunlu PR doğrulaması görünmüyor|release kontrolü korundu, branch kuralları ayrı yönetim kararı|GitHub branches/main|açık|
|D06|P2|supabase/migrations|iki eski ad otomatik geçmişle uyuşmayabilir, sıfırdan kurulum riski|geçmiş eşleme ve geri yükleme provası önerildi|audit-migrations uyarısı|açık|
|D07|P2|app/plans/page.tsx, billing/checkout|Paddle Plus satmıyor, gelir beklentisi etkilenir|kapı korundu, Plus gelir hesabından çıkarıldı|UI ve route uyumlu|açık ticari karar|
|D08|P2|Render nexus|özel healthCheckPath yok ve metrik örneği boş, arıza tespiti sınırlı|ortam değişmedi, readiness ve alarm planlanmalı|Render metadata|açık|
|D09|P3|package-lock.json|bakımı biten dolaylı kitaplıklar ve ESLint, yükseltme riski|kilit korundu, uyumluluk dalı önerildi|npm ci uyarıları, audit 0|açık|
|D10|P2|app/ChatWorkspace.tsx, lib/core/request-guard.ts|geniş istemci koordinasyonu ve any gövdesi değişiklik maliyeti yaratır|önizleme ayrıştırıldı, şema doğrulamasını kademeli taşıyın|TypeScript geçti, tüm alanlar daraltılmadı|açık|
