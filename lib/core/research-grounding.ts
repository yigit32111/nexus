import {evidenceConflicts} from "./research-quality.ts";
import {conflictsWithRfcStatus} from "./rfc-section.ts";
import {indexEvidence,unsupportedClaim} from "./claim-evidence.ts";
import {researchUrlKey,safeResearchUrl,sanitizeWebSources,type WebSource} from "./web-source.ts";
import {auditCitedQuantities} from "./inline-web-citations.ts";

const publishers:Record<string,string>={
 nasa:"nasa.gov",esa:"esa.int",unesco:"unesco.org",who:"who.int",tuik:"tuik.gov.tr",
 tcmb:"tcmb.gov.tr",noaa:"noaa.gov",unicef:"unicef.org",nobel:"nobelprize.org",
 eurostat:"ec.europa.eu",ietf:"ietf.org",w3c:"w3.org",fao:"fao.org",usgs:"usgs.gov",
};
const norm=(s:string)=>s.toLowerCase().normalize("NFKD").replace(/\p{M}/gu,"").replaceAll("ı","i");

// Match actual retrieved origins, never titles, snippets or aggregator host labels.
export function requestedPublishers(query:string){
 const q=norm(query);
 if(!/\b(?:resmi|official|kaynak\w*|atif|cite|citing|sources?|kendi sayfa\w*)\b/u.test(q))return [];
 const domains=new Set<string>();
 for(const name of q.match(/[a-z0-9]+/g)??[]){
  if(!Object.hasOwn(publishers,name)||name==="who"&&!/\bWHO\b|world health organization/u.test(query))continue;
  domains.add(name==="unesco"&&/dunya miras|world heritage/u.test(q)?"whc.unesco.org":publishers[name]);
 }
 return [...domains].slice(0,4);
}
export function fromPublisher(row:WebSource,domain:string){
 const url=safeResearchUrl(row.url);
 if(!url)return false;
 const host=new URL(url).hostname;
 return host===domain||host.endsWith("."+domain);
}
export function missingPublishers(query:string,rows:readonly WebSource[]){
 return requestedPublishers(query).filter(domain=>!rows.some(row=>row.excerpt?.trim()&&fromPublisher(row,domain)));
}

export function evidenceInstruction(query:string,rows:readonly WebSource[]){
 const publishers=requestedPublishers(query);
 const disagreements=evidenceConflicts(rows);
 const assignments=publishers.map(d=>d+" → "+(rows.map((r,i)=>fromPublisher(r,d)?"[web "+(i+1)+"]":"").filter(Boolean).join(" ")||"kaynak yok"));
 return "\nYalnızca getirilen belgelerdeki bilgileri kullan. Ham adres yazma. Her kurumun iddiasından hemen sonra o kurumun [web N] işaretini kullan. Belgede olmayan kimlik, tarih, numara veya kriteri tahmin etme. Eksik bilgiyi açıkça belirt. "+
  assignments.join(", ")+(disagreements.length?" Olası çelişki gösteren kaynak çiftleri ("+disagreements.join(", ")+"). İki görüşü de kaynağıyla belirt, sonucu kesinleştirme.":"");
}

const code=/(\x60{3}[\s\S]*?(?:\x60{3}|$)|~~~[\s\S]*?(?:~~~|$)|\x60+[^\x60\n]*\x60+)/gu;
const marker=/\[web[ \t]+(\d{1,6})\]/giu;
const literal=/\b(?:19|20)\d{2}\b|\((?:i{1,3}|iv|vi{0,3}|ix|x)\)/giu;
function unsupported(statement:string,rows:readonly WebSource[]){
 const evidence=norm(rows.map(row=>row.title+" "+(row.excerpt??"")+" "+new URL(row.url).pathname).join(" "));
 const fields=norm(statement.replace(/\*/g,""));
 const anchors:string[]=[...(fields.match(literal)??[])];
 for(const id of fields.matchAll(/(?:dosya (?:numarasi|no)|property id|dossier|kayit no)\s*[:.#-]?\s*(\d{2,9})\b/gu))anchors.push(id[1]);
 const values=new Set(evidence.match(/\d+|\([ivx]+\)/gu)??[]);
 return anchors.some(a=>!values.has(a));
}

// Literal coverage is a necessary check for sourced figures, not semantic proof.
export function reviewResearchAnswer(text:string,sources:readonly WebSource[],query:string){
 if(!sources.length||!text.trim())return text;
 const rows=sanitizeWebSources(sources);
 if(rows.length!==sources.length)return "Kaynak sırası doğrulanamadı. Kaynaklar panelini kontrol et.";
 const required=requestedPublishers(query);
 const missing=missingPublishers(query,rows);
 if(required.length&&missing.length===required.length)
  return "İstenen resmî kaynaklardan bilgi doğrulanamadı ("+missing.join(", ")+"). Doğrudan belge bağlantısını paylaşabilirsin.";
 const keys=rows.map(r=>researchUrlKey(r.url));
 const cited=new Set<number>();
 const index=indexEvidence(rows);
 const attributionGaps=new Set<string>();
 let removed=false,uncovered=false,invalidQuote=false;
 const reject=()=>{removed=true;return "(bağlantı doğrulanamadı)";};
 function destination(url:string){
  const key=researchUrlKey(url);
  const index=key?keys.indexOf(key):-1;
  return index<0?reject():"[web "+(index+1)+"]";
 }
 const cleaned=text.split(code).map((part,i)=>{
  if(i%2)return part;
  const prose=part
   .replace(/!?\[([^\]\n]{0,300})\]\(\s*<?(https?:\/\/[^\s<>)]{1,1500})>?\s*\)/giu,(_m,_label,url)=>destination(url))
   .replace(/(?:https?:\/\/|www\.)[^\s<>"\x60]+/giu,raw=>{
    const url=raw.replace(/[.,;:!?]+$/u,"");
    return destination(url)+raw.slice(url.length);
   })
   .replace(marker,(token,id)=>rows[Number(id)-1]&&String(Number(id))===id?token:reject());
  let start=0;
  for(const group of prose.matchAll(/(?:\[web[ \t]+\d{1,6}\][ \t]*)+/giu)){
   const ids=Array.from(group[0].matchAll(marker),m=>Number(m[1])-1);
   ids.forEach(id=>cited.add(id));
   const clause=prose.slice(Math.max(start,group.index-500),group.index).trim().replace(/[.!?]+$/u,"").split(/[\n;]|[.!?](?=\s)/u).at(-1)??"";
   const local=ids.map(id=>rows[id]);
   const literal=(s:string)=>s.normalize("NFC").replace(/\s+/g," ").trim();
   // A direct quotation has stricter requirements than a paraphrase. A
   // matching string in another source cannot justify the cited number.
   for(const quote of clause.matchAll(/["“]([^"“”\n]{12,350})["”]/gu)){
    if(!local.some(row=>literal(row.excerpt??"").includes(literal(quote[1]))))invalidQuote=true;
   }
   // Check named attributions against this clause's citations, not every link in the answer.
   const origins=requestedPublishers(clause+" kaynak").filter(domain=>required.includes(domain));
   for(const origin of origins)if(!local.some(row=>fromPublisher(row,origin)))attributionGaps.add(origin);
   if(unsupported(clause,local)||unsupportedClaim(clause,ids,index))uncovered=true;
   start=group.index+group[0].length;
  }
  if(required.length&&unsupported(prose,rows.filter(row=>required.some(d=>fromPublisher(row,d)))))uncovered=true;
  return prose;
 }).join("");
 if(invalidQuote)return /\b(?:what|which|where|quote|sources?|research|search)\b/i.test(query)
  ?"The quotation could not be verified in the cited excerpt. Check the source panel."
  :"Alıntı, belirtilen kaynakta doğrulanamadı. Kaynaklar panelini kontrol et.";
 if(conflictsWithRfcStatus(query,cleaned,[...cited].map(i=>rows[i])))
  return "HTTP durum kodu istenen RFC bölümünde doğrulanamadı. Bölüm başlığını RFC Editor üzerinden kontrol edebilirsin.";
 if(attributionGaps.size)return "Resmî atıf doğrulanamadı ("+[...attributionGaps].join(", ")+"). Kaynaklar panelindeki belgeleri kontrol edebilirsin.";
 const mismatch=uncovered||auditCitedQuantities(cleaned,rows).unmatchedClaims>0;
 if(required.length&&(mismatch||removed))
  return "Yanıttaki bilgi veya bağlantı istenen resmî kaynaklarla doğrulanamadı. Kaynaklar panelinden belgeleri inceleyebilirsin.";
 const uncited=missingPublishers(query,[...cited].map(i=>rows[i]));
 const notes=[];
 if(uncited.length===required.length&&uncited.length)return "İstenen resmî atıf doğrulanamadı ("+uncited.join(", ")+"). Kaynaklar panelindeki belgeleri kontrol edebilirsin.";
 if(uncited.length)notes.push("Resmî atıf doğrulanamadı ("+uncited.join(", ")+").");
 if(mismatch)notes.push("Bazı tarihler veya sayısal bilgiler ilgili kaynak alıntılarında bulunamadı.");
 return [cleaned,...notes].join("\n\n");
}
