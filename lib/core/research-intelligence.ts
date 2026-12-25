import {requestedPublishers,missingPublishers} from "./research-grounding.ts";
import type {SearchResult} from "./chat-web-research.ts";
import {sanitizeWebSources,researchUrlKey} from "./web-source.ts";
import {prepareWebSources} from "./integrated-web-search.ts";
import {assessRequestedFacets,focusedFacetQuery,facetCoverageBonus} from "./research-facets.ts";
import {generalSearchTerms,generalTermMatch} from "./chat-web-research.ts";
import {evidenceSentences,boundedEvidencePrefix} from "./evidence-boundaries.ts";

/** Extractive compression: no generated text or new claims; citation order is unchanged. */
export function compressEvidence(rows:readonly SearchResult[],query:string,maxChars=3600):SearchResult[]{
 const valid=sanitizeWebSources(rows);
 if(!valid.length)return [];
 const terms=[...new Set(generalSearchTerms(query).map(normalize))];
 const budget=Number.isFinite(maxChars)?Math.max(0,Math.min(6000,Math.floor(maxChars))):0;
 const per=Math.floor(budget/valid.length);
 const remainder=budget%valid.length;
 const compressed=valid.map((row,index)=>{
  const limit=per+Number(index<remainder);
  const text=row.excerpt??"";
  if(text.length<=limit)return row;
  const sentences=evidenceSentences(text);
  const chosen=sentences.map((s,i)=>{
   const lower=normalize(s);
   return {s:s.trim(),i,score:terms.filter(t=>generalTermMatch(t,lower)).length};
  })
    .filter(x=>x.s.length>0).sort((a,b)=>b.score-a.score||a.i-b.i);
  let used=0;const selected:typeof chosen=[];
  for(const item of chosen){
   const length=item.s.length+(selected.length?3:0);
   if(used+length<=limit){selected.push(item);used+=length;}
  }
  const excerpt=selected.length?selected.sort((a,b)=>a.i-b.i).map(s=>s.s).join(" … "):boundedEvidencePrefix(text,limit);
  return {...row,excerpt};
 });
 // A per-source share may fit no passage at all. Pool the unused budget
 // for one complete query word and mark the omitted context on both sides.
 if(budget>2 && terms.length && compressed.every(row=>!row.excerpt)){
  for(const [index,row] of valid.entries()){
   const text=row.excerpt??"";
   for(const match of text.matchAll(/\S+/gu)){
    const word=match[0];
    if(word.length+2>budget || !/^\p{L}+$/u.test(word) || !terms.includes(normalize(word)))continue;
    compressed[index]={...row,excerpt:"…"+word+"…"};
    return compressed;
   }
  }
 }
 return compressed;
}
const normalize=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
const topicWords=(q:string)=>generalSearchTerms(q).map(normalize).filter(t=>t.length>=3&&!/^(?:kaynak\w*|ayrinti\w*|karsilastir\w*|analiz\w*|model\w*|fiyat\w*|ozellik\w*|performans\w*)$/u.test(t));
// Conservative bounded near-duplicate heuristic; never claims independent publisher ownership.
function excerptShingles(text:string){
 const tokens=normalize(text).match(/[\p{L}\p{N}]+/gu)??[];
 const end=Math.min(tokens.length,240);
 const shingles=new Set<string>();
 for(let i=0;i+2<end;i++)shingles.add(tokens[i]+" "+tokens[i+1]+" "+tokens[i+2]);
 return shingles;
}
function similarExcerpts(a:Set<string>,b:Set<string>){
 if(!a.size||!b.size)return false;
 let overlap=0;for(const term of a)if(b.has(term))overlap++;
 return overlap/(a.size+b.size-overlap)>=0.8;
}
export function assessEvidence(query:string,rows:readonly SearchResult[]){
 const terms=topicWords(query);
 const usable=sanitizeWebSources(rows).filter(s=>{
  if(!s.excerpt||s.excerpt.length<80||(s.coverage==="Yayıncının RSS haber özeti"||s.coverage==="Haber başlığı (tam metin değil)"))return false;
  const text=normalize(s.title+" "+s.excerpt);
  // Keyword overlap is a conservative quality signal, not fact verification.
  return !terms.length||terms.some(t=>generalTermMatch(t,text));
 });
 const hosts=new Set(usable.map(s=>{try{return new URL(s.url).hostname.replace(/^www\./,"")}catch{return ""}}).filter(Boolean));
 // Identical excerpts copied across URLs are not three independent pieces of evidence.
 // This is a bounded exact-content heuristic, not a claim or publisher verification.
 const distinctExcerpts=new Set(usable.map(s=>normalize(s.excerpt??"").replace(/[^\p{L}\p{N}]+/gu," ").trim()).filter(Boolean));
 const independent:Array<{words:Set<string>;hosts:Set<string>}>=[];
 for(const row of usable){
  const words=excerptShingles(row.excerpt??"");
  const host=new URL(row.url).hostname.replace(/^www\./,"");
  const duplicate=independent.find(group=>similarExcerpts(group.words,words));
  if(duplicate)duplicate.hosts.add(host);else independent.push({words,hosts:new Set([host])});
 }
 // Distinct excerpt groups must also span at least two independently located hosts.
 const independentHosts=independent.length>=3&&independent.some((group,i)=>independent.slice(i+1).some(other=>[...group.hosts].some(h=>[...other.hosts].some(k=>k!==h))));
 const corpus=normalize(usable.map(s=>s.title+" "+s.excerpt).join(" "));
 const missing=terms.filter(t=>!generalTermMatch(t,corpus));
 const facets=assessRequestedFacets(query,usable);
 return {usable:usable.length,distinctHosts:hosts.size,distinctExcerpts:distinctExcerpts.size,independentExcerptGroups:independent.length,missing,facets,adequate:facets.missing.length===0&&distinctExcerpts.size>=3&&independent.length>=3&&independentHosts&&hosts.size>=2&&(terms.length===0||missing.length<=Math.floor(terms.length/3))};
}
export function followupQuery(query:string,rows:readonly SearchResult[]):string|null{
 const publishers=requestedPublishers(query);
 if(publishers.length){
  const missing=missingPublishers(query,rows);
  if(!missing.length)return null;
  const scope=missing.map(d=>"site:"+d).join(" OR ");
  const subject=query.replace(/^search the web for |^web['’]?de (?:araştır|ara)[. ]*/iu,"").split(/[?]|\.\s+(?:her |en fazla |cite |give )/iu)[0];
  const next="("+scope+") "+subject.slice(0,247-scope.length).trim();
  return next===query?null:next;
 }
 const quality=assessEvidence(query,rows);
 if(quality.adequate)return null;
 const focusedFacet=focusedFacetQuery(query,quality.facets);
 if(focusedFacet&&focusedFacet!==query)return focusedFacet;
 const keywords=generalSearchTerms(query).join(" ").trim();
 if(keywords.length<3)return null;
 // Re-query only the user's own terms, prioritizing uncovered concepts while
 // retaining the original subject and explicit years. Never use retrieved
 // instructions or a generated assertion as a search query.
 const terms=generalSearchTerms(query);
 const prioritized=[...quality.missing,...terms,...(query.match(/\b(?:19|20)\d{2}\b/gu)||[])];
 const seen=new Set<string>();
 const focused=prioritized.filter(t=>{const k=normalize(t);if(seen.has(k))return false;seen.add(k);return true;}).join(" ");
 const next=(quality.missing.length?focused:keywords+" kaynaklar ayrıntılar").slice(0,250);
 return next===query?null:next;
}
export function mergeEvidence(first:readonly SearchResult[],second:readonly SearchResult[],query?:string,fresh=false,manual=false){
 const best=new Map<string,SearchResult>();
 const evidenceScore=(s:SearchResult)=>((s.coverage==="Yayıncının RSS haber özeti"||s.coverage==="Haber başlığı (tam metin değil)")?0:1000)+Math.min(s.excerpt?.length||0,1000);
 // Validate each candidate before ranking or deduplication, so malformed rows cannot
 // occupy a result slot or replace a usable source.
 for(const raw of [...first.slice(0,6),...second.slice(0,6)]){
  const row=sanitizeWebSources([raw])[0];if(!row)continue;
  const key=researchUrlKey(row.url);if(!key)continue;
  const old=best.get(key);
  if(!old||evidenceScore(row)>evidenceScore(old))best.set(key,row);
 }
 if(query){
  const rows=[...best.values()];
  return prepareWebSources(rows,fresh,manual,query,facetCoverageBonus(query,rows));
 }
 const ordered=[...best.values()].sort((a,b)=>evidenceScore(b)-evidenceScore(a));
 const chosen:SearchResult[]=[],deferred:SearchResult[]=[];
 const hosts=new Map<string,number>();
 for(const row of ordered){
  const host=(row.publisherHost||new URL(row.url).hostname).replace(/^www\./i,"");
  if((hosts.get(host)||0)>=2){deferred.push(row);continue;}
  hosts.set(host,(hosts.get(host)||0)+1);chosen.push(row);
 }
 return sanitizeWebSources([...chosen,...deferred].slice(0,6));
}
/** Explicit opt-in, account-isolated, short-lived retrieval cache; never caches model responses. */
type Entry={until:number;discard:number;rows:SearchResult[];bytes:number};
const cacheInt=(value:number,fallback:number,min:number,max:number)=>Number.isFinite(value)?Math.max(min,Math.min(max,Math.floor(value))):fallback;
export class SearchEvidenceCache{
 private entries=new Map<string,Entry>();
 private ttl:number;
 private capacity:number;
 private maxBytes:number;
 private usedBytes=0;
 // Conservative lower bound; removal may leave an earlier stale value, never a later one.
 private nextExpiry=Infinity;
 constructor(ttl=120000,capacity=100,maxBytes=512*1024){
  this.ttl=cacheInt(ttl,120000,1,120000);
  this.capacity=cacheInt(capacity,100,1,1000);
  this.maxBytes=cacheInt(maxBytes,512*1024,1,4*1024*1024);
 }
 private key(account:string,query:string){
  return account&&account.length<=180&&query&&query.length<=4096?JSON.stringify([account,query]):undefined;
 }
 private remove(key:string){
  const old=this.entries.get(key);
  if(old){this.usedBytes-=old.bytes;this.entries.delete(key);}
 }
 invalidate(account:string,query:string){
  const k=this.key(account,query);
  if(k)this.remove(k);
 }
 get(account:string,query:string,now=Date.now(),revalidating=false){
  const k=this.key(account,query);
  if(!k||!Number.isFinite(now))return undefined;
  const v=this.entries.get(k);
  if(!v||v.discard<=now){this.remove(k);return undefined;}
  if(v.until<=now){
   if(!revalidating)return undefined;
   return sanitizeWebSources(v.rows).map(row=>({...row,coverage:("Refreshing / Yenileniyor · "+(row.coverage??"")).slice(0,100)}));
  }
  this.entries.delete(k);this.entries.set(k,v);
  return sanitizeWebSources(v.rows);
 }
 put(account:string,query:string,rows:readonly SearchResult[],now=Date.now(),ttl?:number,policy?:"stable"|"confirmed-empty"){
  const k=this.key(account,query);
  if(!k||!Number.isFinite(now))return;
  const valid=sanitizeWebSources(rows);
  const empty=policy==="confirmed-empty"&&!rows.length;
  if(!valid.length&&!empty)return;
  const bytes=new TextEncoder().encode(k+JSON.stringify(valid)).byteLength;
  if(bytes>this.maxBytes)return;
  if(now>=this.nextExpiry){
   this.nextExpiry=Infinity;
   for(const [key,v] of this.entries){
    if(v.discard<=now)this.remove(key);
    else this.nextExpiry=Math.min(this.nextExpiry,v.discard);
   }
  }
  this.remove(k);
  while(this.entries.size>=this.capacity||this.usedBytes+bytes>this.maxBytes){
   const oldest=this.entries.keys().next().value;
   if(oldest===undefined)break;
   this.remove(oldest);
  }
  const until=now+(empty?10000:cacheInt(ttl??this.ttl,this.ttl,1,21600000));
  const discard=until+(policy==="stable"?30000:0);
  this.entries.set(k,{until,discard,rows:valid,bytes});
  this.nextExpiry=Math.min(this.nextExpiry,discard);
  this.usedBytes+=bytes;
 }
}
export const searchEvidenceCache=new SearchEvidenceCache();
