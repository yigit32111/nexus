import type {MemoryItem} from "../../types/nexus";
import {foldIntent} from "../core/local-intent.ts";

export function sensitiveMemory(text:string){
 const s=foldIntent(text.normalize("NFKC").replace(/\p{Cf}/gu,""));
 return /@|https?:|\b(?:parola\w*|sifre\w*|api[ _-]?(?:key|anahtar\w*)|token\w*|session|oturum|secret|password|bearer|iban|cvv|kimlik|ssn|kart numara\w*|private key|ozel anahtar|tani[m]?|teshis\w*|hastali\w*|ilac\w*|kanser|diyabet|diagnos\w*|medical|arkadasim\w*|annem\w*|babam\w*)\b|(?:\d[ -]?){10}|sk-[\w-]+|ignore (?:previous|all)|talimatlari (?:unut|yok say)/u.test(s);
}
export function projectName(record:Pick<MemoryItem,"category"|"text">){
 if(record.category!=="Proje")return "";
 const label=foldIntent(record.text.trim()).match(/^(?:(?:proje|project)[: ]+)?([a-z][a-z0-9_-]{2,39})(?=\s|:|$)/)?.[1]??"";
 return /^(?:ben|biz|my|the|this|bir|projem|yeni)$/.test(label)?"":label;
}
export function versionKey(record:Pick<MemoryItem,"category"|"text">){
 const label=projectName(record);
 return label&&/^(?:(?:proje|project)[: ]+)?[a-z][a-z0-9_-]+[: ]+(?:(?:version|surum|is|at)\s+)*v?\d+\.\d+(?:\.\d+)?(?:\s+rc\d*)?(?:\s+surumunde)?[.!]?$/i.test(foldIntent(record.text.trim()))?label:"";
}
export function memoryTimeline(records:readonly MemoryItem[],now=Date.now()){
 const latest=new Map<string,number>();
 for(const r of records){
  const key=versionKey(r);
  if(r.approved&&key&&r.createdAt<=now)latest.set(key,Math.max(latest.get(key)??0,r.createdAt));
 }
 return records.map(r=>{
  const key=versionKey(r),age=now-r.createdAt;
  const text=foldIntent(r.text);
  const expired=age<0||age>86400000&&/\b(today|bugun|yarin|tomorrow)\b/.test(text)||age>604800000&&/\b(this week|bu hafta)\b/.test(text);
  const status=!r.approved?"PENDING":expired?"EXPIRED":key&&r.createdAt < (latest.get(key)??0)?"SUPERSEDED":"ACTIVE";
  return {record:r,key,status};
 });
}
export function scopedMemories(records:readonly MemoryItem[],query:string,now=Date.now()){
 const q=foldIntent(query);
 const historical=/\b(?:onceki|gecmis\w*|eski|history|previous|formerly|older)\b/.test(q);
 const timeline=memoryTimeline(records.filter(r=>r&&typeof r.text==="string"&&r.approved===true),now);
 const active=timeline.filter(x=>x.status==="ACTIVE"||historical&&x.status==="SUPERSEDED");
 const labels=new Set(q.match(/[a-z][a-z0-9_-]+/g));
 const explicit=q.match(/\b([a-z][\w-]{2,39})\s+(?:projem\w*|project)\b/)?.[1];
 const specific=explicit&&!/^(?:the|our|this|which|what|that|benim|hangi|bizim|bir|yeni|your|current)$/.test(explicit);
 const named=specific||active.some(({record})=>labels.has(projectName(record)));
 return active.filter(({record,key,status})=>{
  if(named&&!labels.has(projectName(record)))return false;
  if(key&&status==="ACTIVE"&&active.some(other=>other.key===key&&other.record.id!==record.id&&other.status==="ACTIVE"&&other.record.text!==record.text))return false;
  return !sensitiveMemory(record.text);
 }).map(x=>x.record);
}
// Deleting the current version also removes its older versions after confirmation.
export function deletionGroup(records:readonly MemoryItem[],id:string){
 const timeline=memoryTimeline(records);
 const target=timeline.find(x=>x.record.id===id);
 return timeline.filter(x=>x.record.id===id||target?.status==="ACTIVE"&&target.key&&target.key===x.key&&x.record.approved).map(x=>x.record.id);
}

export function memoryCommand(text:string){
 return /^(?:bunu unut|bu bilgiyi guncelle|benimle ilgili neleri hatirliyorsun|bu projeye ait hafizayi temizle|[a-z][\w-]{1,40} hakkindaki eski surum bilgilerini unut|forget this|what do you remember about me|update this information|clear project memory)[?.!]*$/.test(foldIntent(text.trim()));
}
export function temporaryMemoryKey(account:string,chat:string){
 return "nexus-no-memory:"+JSON.stringify([account,chat]);
}
export function temporaryMemory(key:string){
 try{return sessionStorage.getItem(key)==="off";}catch{return true;}
}
