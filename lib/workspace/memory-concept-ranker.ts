import type {MemoryItem} from "../../types/nexus";
import {knowledgeIdentifiers,requestedKnowledgeIdentifiers} from "../core/knowledge-identifiers.ts";
import {utf8Bytes} from "../core/context-budget.ts";
/** Bounded, local concept ranking; no embeddings or external requests. */
const normalize=(s:string)=>s.normalize("NFKC").toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
const words=(s:string)=>[...new Set(normalize(s.slice(0,2048)).match(/[\p{L}\p{N}]{3,}/gu)||[])].slice(0,48);
const aliases=[
 ["name","adim","adimi","adin","isim","ismim","ismimi","name"],
 ["age","yas","yasim","yasimi","yasinda","yasindayim","age","aged"],
 ["sport","spor","sporum","sporu","sporunu","brans","bransim","sport","sports"],
 ["taekwondo","tekvando","taekwondo"],
 ["football","futbol","football","soccer"],
 ["tennis","tenis","tennis"],
 ["basketball","basketbol","basketball"],
 ["swimming","yuzme","swimming"],
 ["project","proje","projem","projemi","projemin","projeme","projelerim","projelerimi","projesi","projesinin","project","projects"],
 ["goal","hedef","hedefim","hedefimi","hedefimin","hedeflerim","hedeflerimi","amac","amacim","amacimi","goal","goals"],
 ["preference","tercih","tercihim","tercihimi","tercihlerim","tercihlerimi","preference","preferences"],
 ["concise","kisa","kisaca","ozlu","concise","brief"],
 ["exam","sinav","sinavim","imtihan","exam"],
 ["technology","teknoloji","teknolojiler","teknolojilerle","stack","technologies","technology"],
 ["language","dil","language","lisan"],
 ["software","yazilim","software"],
 ["car","araba","otomobil","car"],
 ["travel","seyahat","gezi","travel"],
 ["book","kitap","kitabim","kitaplar","book","books"],
 ["computer","bilgisayar","bilgisayarim","bilgisayarimi","bilgisayarimin","computer"],
 ["phone","telefon","telefonum","telefonumu","telefonumun","phone"],
 ["student","ogrenci","ogrenciyim","student"],
] as const;
const concepts=new Map<string,string>(aliases.flatMap(group=>group.map(w=>[w,group[0]] as const)));
const sports=new Set(["taekwondo","football","tennis","basketball","swimming"]);
const stop=new Set(["bir","icin","olan","ile","bunu","bana","cok","daha","simdi","what","the","and","for","this","that","you","nasil","kac","nedir","benim","hangi","yapiyorum","yapiyordum","ederim","musun","misin","hakkimda","biliyor","hatirliyor","hatirla","biliyorsun","hatirliyorlar","hatirliyorum","neydi","nelerdi","neyi","hangisiydi","seviyorum","severim","sevdigim","seviyor","about","know","how","old"]);
export function rankCloudMemory(records:readonly MemoryItem[],query:string,maxBytes=2200):string{
 let q=words(query).filter(w=>!stop.has(w));
 if(/\bhow old am i\b/i.test(query))q.push("age");
 const overview=/^(beni hatirliyor musun|benim hakkimda ne biliyorsun|hakkimda ne biliyorsun|what do you know about me)[?.!\s]*$/u.test(normalize(query.trim()));
 // Explicit hyphenated identifiers and quoted project labels must match a full record token/phrase.
 const requestedIds=requestedKnowledgeIdentifiers(query);
 const projectQuery=q.some(w=>concepts.get(w)==="project");
 const phraseKey=(value:string)=>normalize(value).match(/[\p{L}\p{N}]+/gu)?.join(" ")??"";
 const quotedProjects=projectQuery?[...query.slice(0,2048).matchAll(/["“]([^"”\n]{2,80})["”]/gu)].map(m=>phraseKey(m[1])).filter(Boolean).slice(0,3):[];
 // Specific concepts take precedence over their broad category in the same query.
 const specificSports=new Set(q.map(w=>concepts.get(w)).filter((c):c is string=>Boolean(c&&sports.has(c))));
 if(specificSports.size)q=q.filter(w=>concepts.get(w)!=="sport");
 // Multiple aliases of the same concept should not inflate the score.
 const termGroups=new Map<string,string[]>();
 for(const term of q){const key=concepts.get(term)??term;const group=termGroups.get(key)??[];group.push(term);termGroups.set(key,group);}
 if(!q.length&&!overview&&!requestedIds.length)return "";
 const now=Date.now();
 const pool=records.slice(0,100).filter(r=>r.approved);
 const counts=new Map<string,number>();
 for(const row of pool)for(const term of words(row.text))counts.set(term,(counts.get(term)??0)+1);
 const idf=(term:string)=>Math.log(1+(pool.length-(counts.get(term)??0)+.5)/((counts.get(term)??0)+.5));
 const ranked=pool.map((r,i)=>{
  const tokens=words(r.text),meanings=new Set(tokens.map(w=>concepts.get(w)).filter(Boolean));
  const recordIds=new Set(knowledgeIdentifiers(r.text));
  const matchedIds=requestedIds.filter(id=>recordIds.has(id)).length;
  if(requestedIds.length&&!matchedIds)return {r,score:0,i};
  if(quotedProjects.length&&!quotedProjects.some(phrase=>(" "+phraseKey(r.text)+" ").includes(" "+phrase+" ")))return {r,score:0,i};
  if([...meanings].some(c=>c&&sports.has(c)))meanings.add("sport");
  // A record explicitly about a different sport cannot match just generic surrounding words.
  const recordSports=[...meanings].filter((c):c is string=>Boolean(c&&sports.has(c)));
  if(specificSports.size&&recordSports.length&&!recordSports.some(c=>specificSports.has(c)))return {r,score:0,i};
  let score=matchedIds*8;
  for(const [concept,terms] of termGroups){
   if(terms.some(term=>tokens.includes(term)))score+=4;
   else if(meanings.has(concept))score+=3;
   else if(r.category!=="Proje"&&terms.some(t=>t.length>=7&&tokens.some(w=>w.length===t.length&&w[0]===t[0]&&[...w].filter((c,i)=>c!==t[i]).length===1)))score+=1;
  }
  if(overview&&(["Profil","Tercih","Hedef","Proje"].includes(r.category)||["name","age","sport","student","project","goal","preference"].some(c=>meanings.has(c))))score+=4;
  // Break near ties in favor of recently confirmed, useful records.
  // Recency alone cannot introduce an unrelated fact or displace an exact ID.
  if(score>0&&r.createdAt<=now){
   const rarity=q.reduce((sum,t)=>sum+(tokens.includes(t)?idf(t):0),0);
   score+=.35*rarity/(1+rarity);
   const ageDays=(now-r.createdAt)/86400000;
   score+=0.35/(1+ageDays/60)+(r.category==="Tercih"||r.category==="Hedef"?0.08:0);
  }
  return {r,score,i};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||a.i-b.i);
 const budget=Number.isFinite(maxBytes)?Math.max(0,Math.min(2200,maxBytes)):0;
 const seen=new Set<string>(),lines:string[]=[];
 let used=0;
 for(const {r} of ranked){
  const key=normalize(r.text.replace(/\s+/gu," ").trim());
  if(seen.has(key))continue;
  const line="• ["+r.category+"] "+r.text.replace(/\s+/gu," ").trim();
  const bytes=utf8Bytes(line)+(lines.length?1:0);
  if(used+bytes>budget)continue;
  used+=bytes;seen.add(key);lines.push(line);if(lines.length>=8)break;
 }
 return lines.join("\n");
}
