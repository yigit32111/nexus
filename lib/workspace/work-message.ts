import {planWork, type WorkPlan} from "./work-plan.ts";
import type {WorkDestination} from "./work-intent.ts";
import type {Message} from "../../types/nexus.ts";

const fold=(s:string)=>s.toLocaleLowerCase("tr").replaceAll("ı","i").normalize("NFKD")
 .replace(/\p{M}/gu,"").replace(/[’']/g,"").replace(/\s+/g," ").trim();

// Only match a tool name as a complete command. Mentioning a tool in prose
// should not open it, and opening an editor never starts a run.
const names:Record<WorkDestination,RegExp>={
 "science-simulator":/^(?:science simulator|fen simulatoru|bilim simulatoru|sanal deney|simulasyon)$/,
 "math-studio":/^(?:math studio|matematik studyosu|matematik araci)$/,
 "student-dashboard":/^(?:ogrenci (?:kontrol )?paneli|student dashboard|ilerleme paneli)$/,
 "pdf-reader":/^(?:pdf (?:okuyucu(?: ve not defteri)?|not defteri|reader(?: and notebook)?))$/,
 planner:/^(?:calisma planlayicisi|ders planlayicisi|study planner)$/,
 study:/^(?:ogrenme laboratuvari|study lab|learning lab|bilgi kartlari|quiz)$/,
 projects:/^(?:projeler(?:im)?|projects)$/,
 research:/^(?:(?:derin |deep )?(?:arastirma|research)|web arama|web search)$/,
 chart:/^(?:interaktif(?: grafik)?|etkilesimli grafik|interactive(?: chart)?)$/,
 code:/^(?:code lab|kod laboratuvari)$/,
 files:/^(?:artifacts?|belge olusturucu|dosya olusturucu)$/,
 compare:/^(?:multi[ -]?ai|model karsilastirma)$/,
 agent:/^(?:ajan modu|agent mode)$/,
 workflow:/^(?:is akis(?:i|lari)|workflows?)$/,
};
const negated=/\b(?:istemiyorum|kullanma|acma|yapma|baslatma|olusturma|hazirlama|uretme|calistirma|cizme|sorma|gonderme|arama yapma|aramadan|kullanmadan|arastirmadan|arastirma yapma|sadece anlat|internetsiz|never|without|dont|do not|no web)\b/;
const depth=/\b(?:derin(?:lemesine)?|detayli|ayrintili|kapsamli|deep(?: dive)?|in[- ]depth|comprehensive)\b/;
const explicit=/\b(?:arastir(?:ip|in|ir misin|mani|abilir misin)?|arastirma(?:si)? (?:yap\w*|baslat|hazirla\w*)|web(?:de|den)? (?:ara|arama(?:si)? yap|bul|bak)|internet(?:te|ten) (?:ara|bul|bak)|kaynak(?:lar)? bul|research|investigate|search (?:the )?web|look up|deep dive)\b/;
const fresh=/\b(?:guncel\w*|son dakika|en (?:son|yeni)|bugun\w*|su an(?:ki|da)?|bu (?:sezon|hafta)|son (?:24 saat|7 gun|surum)|puan durum\w*|kacinci sirada|hava durumu|doviz kuru|(?:dolar|euro|avro|sterlin) (?:kac|ne kadar|kur\w*)|(?:usd|eur|gbp)[ /]?(?:tl|try)|anlik|haberler\w*|latest|current|today|this week|right now|news|weather|live score|exchange rate)\b/;

export function wantsCurrentWeb(raw:string){
 const q=fold(raw);
 return fresh.test(q)&&!negated.test(q)&&!/\b(?:siir|hikaye|cevir|rewrite|translate|poem|story|gunluk|programim|nasilsin|ne yaptin|ne yapiyorsun|nasil hissediyorsun)\b/.test(q)
  &&/\?|\b(?:bul|ara|arastir|kim|ne|nedir|nasil|ne[yl]er\w*|kac\w*|hangi\w*|listele|goster|soyle|haber\w*|durum\w*|fiyat\w*|surum\w*|kuru|gelisme\w*|what|who|which|show|find|news|weather|price|score|version)\b/.test(q);
}

export function researchSubject(raw:string){
 return raw.trim().replace(/^(?:[İiI]nternette[n]?|web[’\x27]?de|bana|lütfen)\s+/iu,"")
  .replace(/^(?:(?:lütfen|bana|bu konuyu|kaynaklarla|internette|web['’]?de|please)\s+)*(?:(?:derin(?:lemesine)?|detaylı|kapsamlı|deep|in-depth)\s+)?(?:araştırma yap|araştır|ara|research(?: this topic with sources)?|search the web(?: for)?|investigate|look up)(?=\s|:|$)\s*:?\s*/iu,"")
  .replace(/(?:\s+|^)(?:(?:hakkında|konusunda|için|internette|internetten|web['’]?de|kaynaklarla|kaynaklı|derin(?:lemesine)?|kapsamlı|ayrıntılı|detaylı|bir)\s+)*(?:araştırma(?:sı)? (?:yap|başlat)|araştır(?:ır mısın|abilir misin|ıp)?|ara|kaynak bul)(?=[,;.!? ]|$)(?:\s+ve\s+|[,;]\s*).*$/iu,"")
  .replace(/\s+(?:(?:hakkında|konusunda|için|internette|internetten|web['’]?de|kaynaklarla|kaynaklı|derin(?:lemesine)?|kapsamlı|ayrıntılı|detaylı|bir)\s+)*(?:araştırma(?:sı)? (?:yap|başlat)|araştır(?:ır mısın|abilir misin)?|ara|kaynak bul)[.!?]*$/iu,"")
  .replace(/^[“"](.+)[”"]$/u,"$1").trim();
}

// Shared by the Work composer and server. Chat keeps its original classifier.
export function planWorkMessage(raw:string,messages:readonly Message[]=[]):WorkPlan|null{
 const request=raw.trim(),q=fold(request);
 if(!q||request.length>6000||request.includes("\0"))return null;
 if(request.includes("\x60"))return planWork(request,messages);
 if(negated.test(q)||/\b(?:ne demek|nasil (?:yapilir|kullanilir|calisir)|how to|what does)\b/.test(q))return null;
 const command=q.replace(/^(?:lutfen |bana |please )?(?:open |launch |start )?/,"")
  .replace(/(?: (?:ac|baslat|goster|acar misin|acabilir misin|aracini ac))?[.!?]*$/,"");
 const tool=(Object.keys(names) as WorkDestination[]).find(id=>names[id].test(command)||names[id].test(command.replace(/(?:yi|yu|ni|nu|i|u)$/,"")));
 if(tool&&(tool!=="research"||/\b(?:open|launch|start|ac|baslat|goster|acar misin|acabilir misin)\b/.test(q)))return {tool,request,manual:true,...(tool==="research"?{deep:depth.test(q)}:{})};
 if(/^(?:what is|explain) (?:deep )?research\b|\b(?:arastirma|research|web arama) (?:nedir|ne ise yarar)\b/.test(q))return null;
 const base=planWork(request,messages);
 if(/https?:\/\//iu.test(request))return null;
 const research=tool==="research"||explicit.test(q)||/\b(?:webde|internette|internetten|webden)\b.*\b(?:ara|bul|bak|dogrula|kontrol et)\b/.test(q)
  ||depth.test(q)&&/\barastirma\b/.test(q)||base?.steps?.includes("research");
 if(research||base?.steps?.includes("files")&&wantsCurrentWeb(request)){
  const steps=base?.steps?.filter(s=>s!=="research")??[];
  const subject=tool?"":researchSubject(request);
  const academic=/\b(?:crossref|akademik (?:makale\w*|yayin\w*|kaynak\w*)|academic (?:papers?|publications?))\b/.test(q);
  return {...base,tool:"research",request,steps:["research",...steps],deep:depth.test(q),
    query:subject.length<=200?subject:"",academic};
 }
 if(base)return base;
 if(/^(?:bana )?.+ (?:hakkinda|hakkina|icin) (?:bir )?(?:rapor|sunum)[.!]?$/.test(q)){
  const subject=request.replace(/^bana /iu,"").replace(/ (?:hakkında|hakkına|için) (?:bir )?(?:rapor|sunum)[.!]?$/iu,"");
  return {tool:"research",request,steps:["research","files"],query:subject.length<=200?subject:"",format:q.includes("sunum")?"pptx":"pdf"};
 }
 if(/\b(?:ders|calisma|sinav|haftalik) (?:plani\w*|programi\w*)\b/.test(q)&&/yap|hazirla|olustur|planla|cikar/.test(q))return {tool:"planner",request};
 if(/\b(?:grafik|grafig\w*|chart)\b/.test(q)&&/\b(?:ciz|uret|visualize|plot|draw)\b/.test(q))return {tool:"chart",request,steps:["chart"]};
 if(/\b(?:konu|ders|soru|test|quiz|bilgi kart\w*)\b/.test(q)&&/\b(?:test|quiz|soru|bilgi kart\w*)\b/.test(q)&&/\b(?:hazirla|uret|olustur|sor)\b/.test(q))return {tool:"study",request,studyMode:"quiz"};
 if(/\b(?:rapor|sunum|pdf|excel|presentation|report)\b/.test(q)&&/\b(?:yaz|istiyorum|hazirlar misin|write)\b/.test(q))return {tool:"files",request,steps:["files"],format:/sunum|presentation/.test(q)?"pptx":/excel/.test(q)?"xlsx":"pdf"};
 return null;
}
