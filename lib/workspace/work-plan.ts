import {routeWorkRequest,type WorkIntent,type WorkDestination} from "./work-intent.ts";
import type {Message} from "../../types/nexus.ts";

export type Stage="research"|"compare"|"chart"|"files";
export type WorkPlan=WorkIntent & {steps?:Stage[];context?:string;growth?:{start:number;rate:number};manual?:boolean;deep?:boolean;query?:string;academic?:boolean};
const norm=(s:string)=>s.toLocaleLowerCase("tr").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"").trim();
const refuse=/\b(?:istemiyorum|sadece anlat|kullanma|karsilastirma yapma|sorma|olusturma|hazirlama|calistirma|uretme|cizme|yapma|arastirma yapma|gonderme|without|don't|do not|never)\b/;
const explain=/\b(?:nedir|ne demek|nasil (?:yapilir|olusturulur|kullanilir|calisir)|arasindaki fark|what is|how to|difference between)\b/;
function formatFor(q:string):WorkIntent["format"]{
 return /pptx|sunum|powerpoint|presentation/.test(q)?"pptx":/xlsx|excel|spreadsheet/.test(q)?"xlsx":/csv/.test(q)?"csv":/word|docx|duzenlenebilir/.test(q)?"docx":/\btxt\b/.test(q)?"txt":"pdf";
}
export function planWork(raw:string,messages:readonly Message[]=[]):WorkPlan|null{
 const request=raw.trim(),q=norm(request);
 if(!q||request.length>6000||request.includes("\0"))return null;
 const basic=routeWorkRequest(request);
 if(/[`“”"]/.test(request))return basic;
 if(refuse.test(q)||explain.test(q)||/\b(?:gorsel|resim|poster|image|illustration)\b/.test(q))return null;
 const previous=messages.slice(-10).filter(m=>m.id!=="intro"&&m.workspaceArea!=="chat"&&!m.memoryExcluded&&!m.pendingTurn&&!m.attachments?.length);
 const last=(role:string)=>previous.findLast(m=>m.role===role)?.content.slice(0,5000);
 const compare=/\b(?:multi[ -]?ai|(?:iki|2|farkli|baska(?: bir)?|birden (?:cok|fazla)|two|different|another) (?:farkli |ayri |different )?(?:model|ai|yapay zeka)|(?:gpt|chatgpt|claude|gemini)\w* (?:ve|ile|and) (?:gpt|chatgpt|claude|gemini)|ikinci (?:bir )?gorus)/.test(q)&&/sor|cevap|yanit|degerlendir|karsilastir|dusun|gozunden|gorus|incele|kullan|analiz|multi[ -]?ai|ask|answer|compare|opinion/.test(q);
 const follow=/\b(?:bunu|buna|bu soruyu|bu konuyu|onceki|yukaridaki|son yanit|bu veriler|baska (?:bir )?model|this|that|previous|another model)\b/.test(q);
 const context=follow?last(compare?"user":"assistant"):undefined;

 const base={request,...(context?{context}:{})};
 const stages:Stage[]=[];
 if(/\b(?:arastir(?:ir misin|mani|ip|in)?|research|investigate|kaynak bul)\b/.test(q))stages.push("research");
 if(compare)stages.push("compare");
 const growth=q.match(/([\d.]+)\s*(?:kullanici|abone|musteri).*?%\s*(\d+(?:,\d+)?).*?buyu/);
 if(growth&&Number(growth[1].replaceAll(".",""))<=1e8&&Number(growth[2].replace(",","."))<=100&&!stages.length)return {...base,tool:"chart",growth:{start:Number(growth[1].replaceAll(".","")),rate:Number(growth[2].replace(",","."))}};
 if(basic?.tool==="math-studio"||/x\s*(?:\^|2).*grafi/.test(q)){
  const expression=request.replaceAll("²","^2").replaceAll("−","-").match(/(?:^|=|\s)([0-9.+*-]*x(?:\^[0-9]+)?(?:\s*[+*/-]\s*[\dx.]+)*)/i)?.[1];
  return {...base,tool:"math-studio",expression:basic?.expression??expression};
 }
 if(/grafi[kg]|chart|bar graph/.test(q)&&/ciz|olustur|goster|donustur|hazirla|yap|plot|draw|create|generate|veri/.test(q))stages.push("chart");
 if(/pdf/.test(q)&&/okuyucu|sayfa sayfa|isaretle|not defteri|highlight|annotate/.test(q))return {...base,tool:"pdf-reader"};
 if(basic?.tool==="workflow"&&!stages.length)return basic;
 if(/sunum|rapor|belge|pdf|docx|word|excel|pptx|xlsx|csv|powerpoint|presentation|report|spreadsheet/.test(q)&&/hazirla|donustur|aktar|olustur|cikar|uret|yap|create|make|turn into|convert|prepare|generate|kaydet/.test(q)&&basic?.tool!=="pdf-reader")stages.push("files");
 if(stages.length){
  const tool=stages[0];
  return {...base,tool,steps:stages,...(stages.includes("files")?{format:formatFor(q)}:{})};
 }
 if(/(?:beni calistir|quiz me|test me|beni sina)/.test(q))return {...base,tool:"study",studyMode:"adaptive"};
 if(/\b(?:a1|a2|b1|b2|c1|c2)\b/.test(q)&&/ayda|haftada|gunde|seviyesine/.test(q))return {...base,tool:"planner"};
 if(/devre|direnc|voltaj/.test(q)&&/deney|simul|goster|degistir/.test(q))return {...base,tool:"science-simulator",scienceMode:"circuit"};
 if(/proje/.test(q)&&/olustur|yonet|projelerimi ac|yeni proje|create project/.test(q))return {...base,tool:"projects"};
 if(/ajan modu|agent mode|asama asama ilerle|onayimla|planla ve yaz/.test(q))return {...base,tool:"agent"};
 if(/is akisi|workflow/.test(q)&&/hazirla|ac|olustur|create|build/.test(q))return {...base,tool:"workflow"};
 if(context&&/calistir|test et|execute|run/.test(q)){
  const code=routeWorkRequest("Çalıştır\n"+context);
  if(code?.code)return {...code,request};
 }
 return basic&&{...basic,...base};
}
export const tools:WorkDestination[]=["compare","research","files","code","math-studio","science-simulator","study","planner","student-dashboard","pdf-reader","agent","workflow","chart","projects"];
export function semanticCandidate(raw:string){
 const q=norm(raw);
 return q.length>=12&&q.length<=1600&&!refuse.test(q)&&!explain.test(q)&&!/[\x60"“”]/.test(q)&&/\b(?:gorus|bakis aci|fikir al|oyla|model\w*|yapay zeka\w*|ikinci bir|veriler\w*|tablo\w*|simule|deney\w*|slayt\w*|programim\w*|calistir\w*|kaynaklar\w*|materyal\w*|karsilastir\w*|opinion|second perspective|visualize|slides)\b/.test(q);
}
export function parseSuggestion(raw:string,request:string):WorkPlan|null{
 const tool=raw.trim() as WorkDestination;
 if(!tools.includes(tool)||!semanticCandidate(request))return null;
 return {tool,request,...(tool==="files"?{format:formatFor(norm(request))}:{}),...(["compare","chart","research","files"].includes(tool)?{steps:[tool as Stage]}:{})};
}
