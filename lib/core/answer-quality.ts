import {foldIntent} from "./local-intent.ts";

// Applied to substantive chat and work answers across models. Keep translation,
// exact reproduction and explicit output formats under the user's control.
export const answerGuidance="Kullanıcının istediği biçimi koru. Bilgi sorusunu ilk cümlede doğrudan yanıtla. İstenen dilde doğal ve tutarlı yaz. Teknik terimi ilk geçtiği yerde açıkla. Benzer isimleri eş anlamlı sanma. Emin olmadığın terim, çeviri, veri veya kaynak uydurma. İstenmeyen ayrıntıları, tekrarlanan özetleri ve kapanış tekliflerini çıkar. Tabloyu kullanıcı isterse veya birden çok öğeyi aynı ölçütlerle karşılaştırmayı kolaylaştırıyorsa kullan. Hücreleri kısa tut, boş ya da tekrarlı sütun ekleme. Açıklamaları normal paragraflarla ver. Göndermeden önce her iddianın sorulan konuyla ilgili olduğunu, başlıklarla metnin uyuştuğunu ve cümlelerin anlaşılır olduğunu kontrol et.";

export function answerPolicy(query:string){
 const q=foldIntent(query.trim().slice(0,1500));
 const transform=/\b(?:cevir|tercume|aynen|alinti|duzelt|yazim|kurgu|hikaye|siir|translate|verbatim|rewrite|ingilizce|almanca|in english)\b/.test(q);
 const definition=!transform&&q.length<=120&&/^(?:[\p{L}\p{N}'’()-]+\s+){1,7}(?:nedir|ne demek|ne anlama gelir|ne)[?!. ]*$/u.test(q);
 const medical=!transform&&/\b(?:folikulit|folliculitis|hepatit|hepatitis|kil koku|saglik|hastalik|hastalig|semptom|belirti|enfeksiyon|iltihap|tedavi|ilac|asisi|doz|antibiyotik|agri|tibbi|diyabet|kanser|tani(?:si|sal)?\b|medical|symptom|diagnosis|treatment|disease)\w*\b/.test(q);
 const plain=definition&&!/\b(?:tablo\w*|liste\w*|ayrintili|detayli|karsilastir\w*|fark\w*|avantaj\w*|dezavantaj\w*|cesitleri|turleri|asamalari|adimlari)\b/.test(q);
 const instruction=[
  plain?"Kısa tanım sorusu. Sorulan kavramı ilk cümlede doğru adlandır ve tanımla. En fazla bir açıklayıcı örnek ver. Başlık, tablo, adım listesi ve özet ekleme.":"",
  medical?"Sağlık bilgisi verirken hastalık adı, etkilenen organ ve bulguların birbiriyle uyumunu kontrol et. Sorudaki yanlış eşleştirmeyi düzelt. Tanıyla olasılığı ayır. Tanım sorusuna ilaç, doz veya tedavi listesi ekleme. Kaynak kullanıyorsan yalnızca iddiayı destekleyen tıbbi kanıta dayan.":""
 ].filter(Boolean).join(" ");
 // Only defer streaming when a pre-display check can actually change the answer.
 const review=plain||(medical&&/\b(?:folikulit\w*|kil koku iltihabi|hepatit\w*)\b/.test(q));
 return {instruction,medical,plain,review};
}

// Narrow, independently sourced corrections for a known dangerous topic swap.
// Never use a keyword alone to rewrite a comparison or a negative statement.
const follicle="**Folikülit**, derideki kıl köklerinin iltihaplanmasıdır. Kıl çevresinde küçük, bazen irinli veya kaşıntılı kabarcıklar görülebilir. Enfeksiyon ya da tahriş buna yol açabilir. [Mayo Clinic](https://www.mayoclinic.org/diseases-conditions/folliculitis/symptoms-causes/syc-20361634)";
const liver="**Hepatit**, karaciğerin iltihaplanmasıdır. Virüsler ve enfeksiyon dışı nedenlerle gelişebilir. [Dünya Sağlık Örgütü](https://www.who.int/health-topics/hepatitis)";
export function answerCorrection(query:string,answer:string):string|undefined{
 const policy=answerPolicy(query);
 if(!policy.review||!answer.trim())return;
 const q=foldIntent(query.slice(0,1500));
 const a=foldIntent(answer.slice(0,12000)).replace(/[*_#]/g,"");
 const first=a.slice(0,500).replace(/\s+/g," ").split(/[.!?]\s/)[0];
 const follicleQuery=/\b(?:folikulit\w*|kil koku iltihabi)\b/.test(q);
 const liverQuery=/\bhepatit\w*\b/.test(q);
 const swapped=(!/\b(?:yanlis|degil|hatali)\w*/.test(first)&&/\b(?:folikulit\s*\(hepatit\)|hepatit\s*\(folikulit\))/.test(first))||
  (/\bfolikulit\b.{0,60}\b(?:lever|karaciger)\w*.{0,50}iltiha[pb]/.test(first)&&!/(degil|hepatit|kil kok|folikulun)/.test(first))||
  (policy.plain&&follicleQuery&&!liverQuery&&/\bhepatit\b/.test(a)&&!/(kil|sac) (?:kok|folikul)|folikul iltihab/.test(a))||
  (policy.plain&&liverQuery&&!follicleQuery&&/\bfolikulit\b/.test(a)&&!a.includes("karaciger"));
 if((follicleQuery||liverQuery)&&swapped){
  return (liverQuery&&!follicleQuery?[liver,follicle]:[follicle,liver]).join("\n\n");
 }
 // Reject severe language drift only for direct Turkish definitions. Exclude
 // quoted code, proper names, URLs and ordinary bilingual terminology.
 if(!policy.plain||a.includes("```")||/\b(?:orijinal|dilinde|kelime|anlami)\b/.test(q))return;
 const prose=a.replace(/https?:\/\/\S+|`[^`]*`/g," ");
 const foreign=new Set(prose.match(/\b(?:the|is|are|which|with|this|that|from|into|often|and|usually|can|caused|through|also|werden|durch|veroorzaakt|wordt)\b/g));
 if(foreign.size>=6&&!/\b(?:bir|icin|olarak|veya|olan|gibi|ancak|turkce)\b/.test(prose))
  return "Bu tanımı Türkçe ve güvenilir biçimde doğrulayamadım. Terimin geçtiği cümleyi paylaşabilir misin?";
}
