import {sensitiveMemory,scopedMemories,versionKey} from "./memory-lifecycle.ts";
import type {MemoryItem} from "../../types/nexus";
import {messageConversationArea,type ConversationArea} from "../chat/conversation-area.ts";
export function words(text:string){return Array.from(new Set(text.toLocaleLowerCase("tr-TR").match(/[\p{L}\p{N}]{3,}/gu)||[])).slice(0,100)}
const memoryStopWords = new Set(["bir","için","olan","ile","bunu","bana","çok","daha","şimdi","what","the","and","for","this","that","you","nasıl","kaç","nedir","benim","hangi","yapıyorum","yapıyordum","ederim","musun","mısın","hakkımda","biliyor","hatırlıyor","misin","what's","how","old"]);

// Explicit, bounded concepts; do not use arbitrary short prefixes.
const conceptGroups = [
  ["yazılım","software"],["sınav","imtihan","exam"],["seyahat","gezi","travel"],["renk","color","colour"],
  ["kitap","book"],["yemek","food"],["müzik","music"],["telefon","phone"],["bilgisayar","computer"],
  ["doğumgünü","birthday"],["tatil","vacation"],["araba","otomobil","car"],
  ["yaş","yaşım","yaşında","yaşındayım","yaşındasın","yaşımı","yaşındaki","yaşındaydım","yaşındaydı","age","aged"],
  ["isim","ismim","ismimi","adım","adımı","adın","adı","name"],
  ["spor","sporum","sporu","sporunu","sporla","branşım","branş","tekvando","taekwondo","tenis","futbol","basketbol","yüzme","voleybol","jimnastik","atletizm","sport","sports"],
  ["meslek","mesleğim","işim","öğrenci","öğrenciyim","öğrencisi","student","occupation"],
  ["hedef","hedefim","hedeflerim","amaç","amacım","goal","goals"],
  ["proje","projem","projemin","projelerim","project","projects"],
  ["tercih","tercihim","tercihlerim","tercihleri","preference","preferences"],
  ["kısa","kısaca","özlü","concise","brief"],
];
const concepts = new Map(conceptGroups.flatMap(group => group.map(word => [word, group[0]] as const)));
function memoryTerms(query:string){
 const terms=words(query).filter(word=>!memoryStopWords.has(word));
 // Common English age question has no literal "age" token.
 if(/\bhow old am i\b/i.test(query)) terms.push("age");
 return [...new Set(terms)];
}
function memoryScore(query: string[], text: string) {
  const tokens = words(text.replace(/^\s*•?\s*\[[^\]]{1,24}\]\s*/u,""));
  const meanings = new Set(tokens.map(token => concepts.get(token)).filter(Boolean));
  let score = 0;
  for (const word of query) {
    if (tokens.includes(word)) score += 3;
    else if (concepts.has(word) && meanings.has(concepts.get(word))) score += 2;
    else if (tokens.some(token => Math.min(token.length, word.length) >= 5 &&
      (token.startsWith(word) || word.startsWith(token)))) score++;
  }
  return score;
}

export function relevantMemory(memory: string, query: string) {
  const terms = memoryTerms(query);
  const profileOverview = /^(?:beni hatırlıyor musun|benim hakkımda ne biliyorsun|hakkımda ne biliyorsun|what do you know about me)[?.!\s]*$/iu.test(query.trim());
  if (!terms.length && !profileOverview) return "";
  const lines = new Set(memory.slice(0, 24000).split("\n").map(line => line.trim()).filter(Boolean));
  return Array.from(lines, text => ({ text, score: memoryScore(terms, text) + (profileOverview && (/^\s*•?\s*\[(?:Profil|Tercih|Hedef|Proje)\]/u.test(text) || words(text).some(w=>["yaş","isim","spor","meslek","hedef","proje","tercih"].includes(concepts.get(w) || ""))) ? 4 : 0) }))
    .filter(item => item.score > 0).sort((a, b) => b.score - a.score)
    .slice(0, 8).map(item => item.text).join("\n").slice(0, 3000);
}
type HistoryLine={role:"user"|"assistant";content:string;createdAt?:number};
function mayRecall(m:unknown,forgetBefore=0):m is HistoryLine{
 if(!m||typeof m!=="object")return false;
 const line=m as Partial<HistoryLine>&{memoryExcluded?:boolean;pendingTurn?:boolean};
 return !line.memoryExcluded&&!line.pendingTurn&&
  (line.role==="user"||line.role==="assistant")&&typeof line.content==="string"&&
  (!forgetBefore||(typeof line.createdAt==="number"&&Number.isSafeInteger(line.createdAt)&&line.createdAt>forgetBefore))&&
  !sensitiveMemory(line.content.slice(0,4000));
}

export function summarizeHistory(messages:readonly unknown[]){
 const seen=new Set<string>();
 const lines=messages.slice(-18).flatMap(m=>{
  if(!mayRecall(m))return [];
  const text=m.role+": "+m.content.replace(/\s+/g," ").slice(0,180);
  if(seen.has(text))return [];
  seen.add(text);
  return [text];
 });
 return lines.join("\n").slice(0,2200);
}
export function runMiniCode(source:string){
 if(source.length>4000)throw Error("Kod çok uzun.");
 const vars=new Map<string,number>();const output:string[]=[];
 const lines=source.split("\n").filter(x=>x.trim()&&!x.trim().startsWith("#"));
 if(lines.length>60)throw Error("En fazla 60 satır.");
 function expr(s:string){
  const ts=s.match(/\d+(?:\.\d+)?|[A-Za-z_][A-Za-z0-9_]*|[()+\-*/%]/g)||[];
  if(ts.join("")!==s.replace(/\s/g,"")||ts.length>100)throw Error("Geçersiz ifade");
  let i=0;
  function atom():number{const t=ts[i++];if(t==="("){const v=add();if(ts[i++]!==")")throw Error("Parantez hatası");return v}if(t==="+"||t==="-")return(t==="-"?-1:1)*atom();if(t&&/^\d/.test(t))return Number(t);if(t&&vars.has(t))return vars.get(t)!;throw Error("Bilinmeyen değer: "+(t||""))}
  function mul():number{let v=atom();while(["*","/","%"].includes(ts[i])){const op=ts[i++],r=atom();v=op==="*"?v*r:op==="/"?v/r:v%r}return v}
  function add():number{let v=mul();while(ts[i]==="+"||ts[i]==="-"){const op=ts[i++],r=mul();v=op==="+"?v+r:v-r}return v}
  const v=add();if(i!==ts.length||!Number.isFinite(v)||Math.abs(v)>1e15)throw Error("Geçersiz sonuç");return v;
 }
 let steps=0;
 const indent=(s:string)=>s.match(/^ */)![0].length;
 if(lines.some(l=>/^ *\t/.test(l)))throw Error("Girinti için boşluk kullan.");
 function execute(start:number,end:number,level:number,depth:number){
  if(depth>4)throw Error("Döngü derinliği aşıldı.");
  for(let i=start;i<end;i++){
   if(++steps>1000)throw Error("İşlem sınırı aşıldı.");
   const line=lines[i],s=line.trim();if(indent(line)!==level)throw Error("Girinti hatası");
   const loop=s.match(/^for ([A-Za-z_][A-Za-z0-9_]*) in range\((.+)\):$/);
   if(loop){let j=i+1;while(j<end&&indent(lines[j])>level)j++;if(j===i+1)throw Error("Döngü gövdesi gerekli");
    const n=expr(loop[2]);if(!Number.isSafeInteger(n)||n<0||n>100)throw Error("range: 0–100 tam sayı");
    for(let k=0;k<n;k++){vars.set(loop[1],k);execute(i+1,j,indent(lines[i+1]),depth+1)}i=j-1;continue;
   }
   const pr=s.match(/^print\((.*)\)$/),assign=s.match(/^([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.+)$/);
   if(pr)output.push(String(expr(pr[1])));else if(assign)vars.set(assign[1],expr(assign[2]));else output.push(String(expr(s)));
   if(output.length>500)throw Error("Çıktı sınırı aşıldı.");
  }
 }
 execute(0,lines.length,0,0);
 return output.join("\n");
}
export type Bar={label:string;value:number};
export function parseChart(raw:string):{title:string;bars:Bar[]}|null {
 try{const x=JSON.parse(raw);if(!x||typeof x.title!=="string"||!Array.isArray(x.bars)||x.bars.length<1||x.bars.length>20)return null; if(x.bars.some((b:any)=>!b||typeof b.label!=="string"||typeof b.value!=="number"||!Number.isFinite(b.value)||b.value<0||b.value>1e12))return null;return {title:x.title.slice(0,120),bars:x.bars.map((b:Bar)=>({label:b.label.slice(0,60),value:b.value}))}}catch{return null}
}

export function recallChats(rows:unknown,query:string,currentId:string,projectId:string|null,area?:ConversationArea,forgetBefore=0){
 if(!Array.isArray(rows))return "";
 const q=memoryTerms(query);if(!q.length)return "";
 const candidates:{text:string;score:number;content:string;version?:MemoryItem}[]=[];
 const versions:MemoryItem[]=[];
 for(const row of rows.slice(0,12)){
  if(!row||typeof row.id!=="string"||row.id===currentId||(row.project_id??null)!==projectId||!Array.isArray(row.messages))continue;
  if(area&&(messageConversationArea(row.messages)??(row.project_id?"work":"chat"))!==area)continue;
   const title=String(row.title||"Sohbet").slice(0,100);
   const label=sensitiveMemory(title)||forgetBefore||row.messages.some((line:unknown)=>!!line&&typeof line==="object"&&"memoryExcluded" in line&&line.memoryExcluded)?"Sohbet":title;
  for(const m of row.messages.slice(-24)){
   if(!mayRecall(m,forgetBefore)||m.role!=="user")continue;
   const content=m.content.slice(0,4000).replace(/\s+/g," ").trim();
   const record:MemoryItem={id:String(versions.length),text:content,approved:true,category:"Proje",createdAt:m.createdAt??0};
   const version=versionKey(record)?record:undefined;
   if(version)versions.push(version);
   const score=memoryScore(q,content);
   if(score>0)candidates.push({text:label+": "+content.slice(0,500),score,content,version});
  }
 }
 const active=new Set(scopedMemories(versions,query));
 const unique=new Map<string,string>();
 for(const hit of candidates.sort((a,b)=>b.score-a.score)){
  if(hit.version&&!active.has(hit.version))continue;
  const key=hit.content.normalize("NFC").toLocaleLowerCase("tr-TR");
  if(!unique.has(key))unique.set(key,hit.text);
  if(unique.size>=4)break;
 }
 return [...unique.values()].join("\n").slice(0,2200);
}
