# Windows sınırı

lib/ai/types.ts ve HTTP metadata sözleşmesi platform bağımsızdır. Sunucudaki bağlantı UUID ve finansman kimliği paylaşılabilir. Web kasası anahtarı, service-role anahtarı, şifreli zarf ve sağlayıcı kimlik bilgisi Desktop istemcisine aktarılmamalıdır.

Cihaza özel ayrı mod için Tauri 2 Rust tarafında kullanıcı kapsamlı Windows Credential Manager generic credential kullanın. Hedef adını uygulama, hesap, sağlayıcı ve cihaz bağlantı UUID ile ayırın. JS yalnız opak kimlik ve son dört karakter görsün. Rust izin listesiyle sabit sağlayıcıya gönderim, silmede CredDeleteW ve hesap değişiminde iptal uygulanmalı. Kimlik bilgisini WebView depolarına ve günlüklere yazmayın. Cihazdan doğrudan giden trafik sunucu rezervasyonlarına dahil sayılamaz. Sınırlar ve istatistikler ayrı etiketlenmelidir. Desktop kodu eklenmedi.
