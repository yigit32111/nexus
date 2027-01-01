import {priceText} from "../billing/offers.ts";
type ProductIntent="features"|"pro";
const normalize=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").replace(/[’']/gu,"").replace(/[?!.,:;]+$/u,"").replace(/\s+/g," ").trim();
/** Only direct product FAQs; do not intercept coding, translation or unrelated subscriptions. */
export function productIntent(query:string):ProductIntent|null{
 if(query.length>240||/[\r\n\x60"“”]/u.test(query))return null;
 const q=normalize(query).replace(/^(?:selam|merhaba) /u,"");
 if(/^(?:(?:senin|nexus(?: ai)?(?:un|in)?) )?(?:ozelliklerin|ozellikleri|ozellikler) (?:neler|nelerdir|ne|nedir)(?: acaba)?$/u.test(q)||
    /^(?:neler yapabilirsin|ne yapabilirsin|neler yapabiliyorsun|ne yapabiliyorsun|kendini tanit|nexus ne yapabilir|nexus neler yapabilir|nexus(?: ai)?(?:un|in)? tum ozelliklerini (?:say|anlat|listele))$/u.test(q))return "features";
 if(/^(?:neden )?(?:(?:senin|nexus(?: ai)?(?:un|in)?) )?(?:pro(?: plus)?(?: surumunu| uyeligini| paketini)?|ucretli surumunu) (?:neden )?(?:alayim|almaliyim|satin alayim|satin almaliyim|almak mantikli mi|almaya deger mi)(?: acaba)?$/u.test(q)||
    /^(?:(?:senin|nexus(?: ai)?(?:un|in)?) )?(?:pro(?: plus)?|pro surumu|pro uyeligi) (?:ne ise yarar|ne sunuyor|ne sunar|ozellikleri neler|avantajlari neler|kac tl|kac dolar|ne kadar|fiyati nedir|farki nedir|nedir|almaya deger mi)$/u.test(q)||
    /^(?:free|ucretsiz(?: surum)?) (?:ile|ve) pro(?: plus)?(?: arasindaki)? (?:fark|farki|farklar|farklari) (?:ne|neler|nedir|nelerdir)$/u.test(q)||
    /^(?:pro ile free arasindaki fark nedir|pro ve free farki nedir|pro almali miyim|neden pro|neden pro alayim)$/u.test(q))return "pro";
 return null;
}
export function productAnswer(intent:ProductIntent):string{
 const facts="NEXUS Auto, uygun ücretsiz modeller arasından göreve göre seçim yapar; ücretli modele kendiliğinden geçmez.";
 const features=[
  "**Sohbet ve düşünme:** Türkçe sohbet, kod ve matematik yardımı, hızlı/dengeli/derin düşünme seçenekleri.",
  "**Araştırma:** Kaynaklı web araştırması, açık HTTPS sayfalarını okuma ve analiz etme (erişim ve metin sınırları geçerlidir).",
  "**Dosya ve görsel:** Yüklenen PDF/TXT belgelerini okuma, uyumlu modellerle görsel inceleme.",
  "**Çalışma alanı:** Projeler, Gems, isteğe bağlı hafıza ve geçmiş bağlamı; Canvas, belge ve tablo çıktıları.",
  "**Ses ve kişiselleştirme:** Desteklenen tarayıcılarda sesli sohbet, tema ve yanıt üslubu seçenekleri."
 ].map(x=>"- "+x).join("\n");
 const plan="| Paket | Aylık fiyat | Ücretli model kapasitesi |\n|---|---:|---:|\n| Free | Ücretsiz | Dahil değil |\n| Pro | "+priceText("pro")+" | 1× |\n| Pro Plus | "+priceText("plus")+" | 2,5× |\n\n5 saatlik ve haftalık sohbet limitleri giriş ve yanıt tokenlarına göre azalır. Günlük istek kotası ayrıdır. Ücretli modellerde modelin tarifesi de hesaba katılır. Sınırsız kullanım veya daha doğru yanıt garantisi yoktur. Güncel satış durumu ve hesap hakları için [Üyelikler](/plans) sayfasını kontrol edebilirsin.";
 if(intent==="pro")return "Pro, doğrulanmış ücretli modelleri manuel seçmek ve karmaşık analiz, kodlama veya uzun çalışmalar için farklı modeller denemek istediğinde faydalı olabilir. "+facts+"\n\n"+plan+"\n\nGünlük sohbet ve kaynaklı araştırma için Auto sana yetiyorsa Free ile devam etmen de mantıklı.";
 return "Ben NEXUS, bir yapay zekâ çalışma alanıyım. "+facts+"\n\n"+features+"\n\nBazı yetenekler hesap, ayar, tarayıcı ve sunucu yapılandırmasına bağlıdır. Deneysel PDF bağlantısı okuma ve görsel üretimi gibi özelliklerin her hesapta etkin olduğunu garanti edemem. Ücretli model seçenekleri için [Üyelikler](/plans) sayfasına bakabilirsin.";
}
