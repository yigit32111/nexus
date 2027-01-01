/** Deliberate local dispatch for paid image creation, never a general-purpose classifier.
 * Only the current explicitly submitted text is examined. Uncertain requests stay in chat.
 */
export function imageCreationPrompt(raw:unknown):string|null{
 if(typeof raw!=="string")return null;
 const text=raw.trim();if(!text)return null;
 const command=text.match(/^\/(?:ciz|çiz|imagine|image)\s+([\s\S]+)$/iu);
 if(command)return command[1].trim()||null;
 if(text.length>4000||/[\u0000-\u001f\u007f]/u.test(text))return null;
 const q=text.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").trim();
 // No inference call or charge for examples, discussions, instructions, retrieval, edits or compound research.
 if(/["“”«»\x60]/u.test(q)||/\b(?:nasil|neden|nedir|ne demek|ornek|prompt|istem|komut|kod\w*|html|svg|ascii|python|javascript|typescript|oyun\w*|uygulama\w*|web sitesi|grafi[kg]\w*|fonksiyon\w*|parabol\w*|graph|plot|chart|denklem\w*|tablo\w*|dosya\w*|belge\w*|video\w*|animasyon\w*|arastir\w*|internette|webde|bul|goster|indir|incele|analiz\w*|duzenle|degistir|kaldir|cizme|uretme|olusturma|yapma|dont|don['’]t|do not|without|how to|explain|tutorial|example|find|search|edit|modify|code|tarif\w*|yem\w*|yaz|yazar misin|yazabilir misin|metin\w*|plan\w*|hikaye\w*|siir\w*|senaryo\w*|acikla|anlat|oner\w*|talimat\w*|rehber\w*|rapor\w*|sunum\w*|sarki\w*|text|story|recipe|instructions|report|write|explain|description|describe|heykel\w*|maket\w*|kostum\w*|kukla\w*|oyuncak\w*|3d model\w*|modelle\w*|gercek hayatta|fiziksel\w*)\b/u.test(q))return null;
 // A single explicit Turkish command followed by a subject. A typo, a
 // question or a mixed/negated instruction still requires clarification.
 if(/^(?:gorsel|resim) (?:olustur|uret):\s*[\p{L}\d][\p{L}\d .,!\-]{2,300}$/u.test(q)
   &&!/\b(?:ama|fakat|ancak|sadece|yalnizca|degil|hayir|vazgec\w*|iptal\w*|istem\w*|ornek\w*|dene\w*|test\w*|uretme\w*|olusturma\w*|yapma\w*|cizme\w*|ucret\w*|para\w*|onay\w*|olmasin|yok|yapmadan|olusturmadan|uretmeden|mi|mu)\b/u.test(q))return text;
 const visual=/\b(?:gorsel(?:i|ini)?|resim|resmi|resmini|fotograf(?:i|ini)?|illustrasyon(?:u)?|cizim(?:i)?|poster(?:i)?|afis(?:i)?|logo(?:su|sunu)?|wallpaper|image|picture|photo|illustration|drawing|artwork)\b/u;
 // Do not treat requests to train, breed, describe or count a real animal as images.
 if(/\b(?:cogalt\w*|yetistir\w*|egit\w*|evcillestir\w*|breeding|breed|train|count|sayisini|uretimini|uretimi)\b/u.test(q))return null;
 const end=/\b(?:ciz|cizer misin|cizebilir misin|uret|uretir misin|uretebilir misin|olustur|olusturur musun|olusturabilir misin|yap|yapar misin|yapabilir misin)(?: lutfen)?[.!? ]*$/u;
 const draw=/\b(?:ciz|cizer misin|cizebilir misin)(?: lutfen)?[.!? ]*$/u;
 // A bare "make/generate" needs a concrete subject immediately before the verb.
 // Avoid matching unrelated words such as "atama" or "evrak".
 const subjectEnd=/\b(?:kus(?:u)?|kedi(?:yi)?|kopek|kopegi|ejderha(?:yi)?|at(?:i)?|balik|baligi|kaplan(?:i)?|aslan(?:i)?|maymun(?:u)?|goril(?:i)?|sempanze(?:yi)?|orangutan(?:i)?|fil(?:i)?|zurafa(?:yi)?|zebra(?:yi)?|panda(?:yi)?|ayi(?:yi)?|tilki(?:yi)?|tavsan(?:i)?|sincap|sincabi|penguen(?:i)?|yunus(?:u)?|balina(?:yi)?|kelebek|kelebegi|deve(?:yi)?|robot(?:u)?|manzara(?:yi)?|orman(?:i)?|dag(?:i)?|sahil(?:i)?|araba(?:yi)?|ev(?:i)?|cicek|cicegi|portre(?:yi)?|sehir|sehri|gezegen(?:i)?|uzay gemisi(?:ni)?|karakter(?:i)?)$/u;
 if(end.test(q)){
  const object=q.replace(end,"").trim();
  if(object&&(visual.test(object)||draw.test(q)||subjectEnd.test(object)))return text;
 }
 const english=q.match(/^(?:please )?(draw|generate|create|make) (?:a |an |the )?(.+)$/u);
 if(english){
  const object=english[2];
  if((english[1]==="draw"||english[1]==="generate"||english[1]==="create")&&/^(?:(?:red|blue|small|large|beautiful|realistic|cute|happy) )*(?:monkey|gorilla|chimpanzee|elephant|giraffe|zebra|panda|bear|fox|rabbit|squirrel|penguin|dolphin|whale|butterfly) (?:holding|sitting|standing|wearing|eating|in|on|under) .+$/u.test(object))return text;
  if(visual.test(object)||/^(?:(?:red|blue|small|large|beautiful|realistic|cute) )*(?:bird|cat|dog|dragon|monkey|gorilla|chimpanzee|elephant|giraffe|zebra|panda|bear|fox|rabbit|squirrel|penguin|dolphin|whale|butterfly|landscape|portrait|robot|mountain|flower|car|house)(?:[.!? ]*)$/u.test(object))return text;
 }
 return null;
}

/** This is a clarification-only fallback, never an image authorization.
 * A failed semantic planner must not silently invent a text answer for an
 * apparently incomplete visual instruction. No subject vocabulary is needed. */
export function possibleIncompleteImageRequest(raw:unknown){
 if(typeof raw!=="string"||raw.length>800||raw.length<6||/[\u0000-\u001f\u007f]/u.test(raw))return false;
 const q=raw.trim().toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
 if(/["“”«»\x60]/u.test(q)||/\b(?:prompt|istem|kod\w*|hikaye\w*|metin\w*|rapor\w*|oyun\w*|uygulama\w*|acikla|arastir\w*|bul|yaz|uretme|cizme|yapma|do not|don't|without)\b/u.test(q))return false;
 return /\b(?:gorsel(?:i|ini)?|resim|resmi|resmini|fotograf(?:i|ini)?|image|picture|illustration)\b/u.test(q)&&/\b(?:ya|yp|yap|ci|cz|ciz|ure|uret|olus|olustur|generat|draw|creat)(?:[.!? ]*)$/u.test(q)||
   /^(?:bana|benim icin) (?:\S+ ){2,}\S+ (?:ya|yp|ci|cz|ure|olus)[.!? ]*$/u.test(q);
}
export function imageHandoffResponse(){
 return new Response(null,{status:204,headers:{"Cache-Control":"private, no-store","X-Nexus-Tool-Intent":"image","X-Nexus-Tool-Dispatch":"client_image"}});
}
