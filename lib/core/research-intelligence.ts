import type {SearchResult} from "./chat-web-research.ts";
import {safeResearchUrl,sanitizeWebSources} from "./web-source.ts";
import {generalSearchTerms} from "./chat-web-research.ts";

/** Extractive compression: no generated text or new claims; citation order is unchanged. */
export function compressEvidence(rows:readonly SearchResult[],query:string,maxChars=3600):SearchResult[]{
 const valid=sanitizeWebSources(rows);
 if(!valid.length)return [];
 const terms=generalSearchTerms(query).map(t=>t.toLocaleLowerCase("tr-TR"));
 const per=Math.max(100,Math.floor(Math.min(6000,Math.max(600,maxChars))/valid.length));
 return valid.map(row=>{
  const text=row.excerpt??"";
  if(text.length<=per)return row;
  const sentences=text.match(/[^.!?\n]+(?:[.!?]+(?=\s|$)|$)/g)??[text];
  const chosen=sentences.map((s,i)=>({s:s.trim(),i,score:terms.filter(t=>s.toLocaleLowerCase("tr-TR").includes(t)).length}))
    .filter(x=>x.s.length>0).sort((a,b)=>b.score-a.score||a.i-b.i);
  let used=0;const selected:typeof chosen=[];
  for(const item of chosen){
   if(used+item.s.length+1<=per){selected.push(item);used+=item.s.length+1;}
  }
  const excerpt=selected.length?selected.sort((a,b)=>a.i-b.i).map(s=>s.s).join(" … "):text.slice(0,per);
  return {...row,excerpt:excerpt.slice(0,per)};
 });
}
const normalize=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
const topicWords=(q:string)=>generalSearchTerms(q).map(normalize).filter(t=>t.length>=3&&!/^(?:kaynak\w*|ayrinti\w*|karsilastir\w*|analiz\w*|model\w*|fiyat\w*|ozellik\w*|performans\w*)$/u.test(t));
export function assessEvidence(query:string,rows:readonly SearchResult[]){
 const terms=topicWords(query);
 const usable=rows.filter(s=>s.excerpt&&s.excerpt.length>=80);
 const hosts=new Set(usable.map(s=>{try{return new URL(s.url).hostname.replace(/^www\./,"")}catch{return ""}}).filter(Boolean));
 const corpus=normalize(usable.map(s=>s.title+" "+s.excerpt).join(" "));
 const missing=terms.filter(t=>!corpus.includes(t));
 return {usable:usable.length,distinctHosts:hosts.size,missing,adequate:usable.length>=3&&hosts.size>=2&&(terms.length===0||missing.length<=Math.floor(terms.length/3))};
}
export function followupQuery(query:string,rows:readonly SearchResult[]):string|null{
 const quality=assessEvidence(query,rows);
 if(quality.adequate)return null;
 const keywords=generalSearchTerms(query).join(" ").trim();
 if(keywords.length<3)return null;
 const next=(quality.missing.length?quality.missing.join(" ")+" "+keywords:keywords+" kaynaklar ayrıntılar").slice(0,250);
 return next===query?null:next;
}
export function mergeEvidence(first:readonly SearchResult[],second:readonly SearchResult[]){
 const seen=new Set<string>();
 return sanitizeWebSources([...first,...second].filter(s=>{
  const u=safeResearchUrl(s.url);if(!u||seen.has(u))return false;seen.add(u);return true;
 }).sort((a,b)=>Number(Boolean(b.excerpt&&b.excerpt.length>=80))-Number(Boolean(a.excerpt&&a.excerpt.length>=80))).slice(0,6));
}
/** Explicit opt-in, account-isolated, short-lived retrieval cache; never caches model responses. */
type Entry={until:number;rows:SearchResult[]};
export class SearchEvidenceCache{
 private entries=new Map<string,Entry>();
 private ttl:number;
 private capacity:number;
 constructor(ttl=120000,capacity=100){this.ttl=ttl;this.capacity=Math.max(1,capacity);}
 private key(account:string,query:string){return JSON.stringify([account,query]);}
 get(account:string,query:string,now=Date.now()){
  const k=this.key(account,query),v=this.entries.get(k);
  if(!v||v.until<=now){this.entries.delete(k);return undefined;}
  return sanitizeWebSources(v.rows);
 }
 put(account:string,query:string,rows:readonly SearchResult[],now=Date.now()){
  if(!account||!query||!rows.length)return;
  for(const [k,v] of this.entries)if(v.until<=now)this.entries.delete(k);
  const k=this.key(account,query);
  this.entries.delete(k);
  while(this.entries.size>=this.capacity){const oldest=this.entries.keys().next().value;if(oldest===undefined)break;this.entries.delete(oldest);}
  this.entries.set(k,{until:now+this.ttl,rows:sanitizeWebSources(rows)});
 }
}
export const searchEvidenceCache=new SearchEvidenceCache();
