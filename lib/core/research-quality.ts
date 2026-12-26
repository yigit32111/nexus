import {unsafeEvidence} from "./evidence-safety.ts";
import {foldIntent} from "./local-intent.ts";
import {citedStatements} from "./inline-web-citations.ts";
import {evidenceSentences} from "./evidence-boundaries.ts";
import {researchUrlKey,sanitizeWebSources,type WebSource} from "./web-source.ts";
const words=(s:string)=>[...new Set(foldIntent(s).match(/[a-z]{3,}/g)??[])];
function overlap(a:string[],b:string[]){
 const set=new Set(b);
 return a.filter(x=>set.has(x)).length/Math.max(1,a.length);
}
export function sourceKind(row:WebSource){
 const {hostname:h,pathname:path}=new URL(row.url);
 if(/^(?:api\.)?(?:crossref\.org|arxiv\.org|doi\.org|pubmed\.ncbi\.nlm\.nih\.gov)$/.test(h))return "ACADEMIC";
 if(/\.gov(?:\.tr|\.uk)?$/.test(h)&&/\/\w/.test(path))return "GOVERNMENT";
 if(h==="www.rfc-editor.org"||h==="rfc-editor.org")return "PRIMARY";
 if(/^(?:docs|developer)\./.test(h)||/\/docs\//.test(path))return "DOCUMENTATION";
 if(row.coverage?.startsWith("Resmî"))return "OFFICIAL";
 if(/RSS/.test(row.coverage??""))return "NEWS";
 if(/^(?:www\.)?(reddit\.com|stackoverflow\.com)$/.test(h))return "COMMUNITY";
 if(/^blog\./.test(h)||path.includes("/blog/"))return "BLOG";
 return "UNKNOWN";
}
export function sourceQuality(row:WebSource,query:string,peers:readonly WebSource[],now=Date.now()){
 const q=foldIntent(query),kind=sourceKind(row),text=row.excerpt??"";
 const history=/\b(?:history|tarih)\b/.test(q)||[...q.matchAll(/\b(?:19|20)\d{2}\b/g)].some(y=>Number(y[0])<new Date(now).getUTCFullYear());
 const news=/\b(?:news|haber\w*|today|bugun|latest)\b/.test(q);
 const primary=/\b(?:study|akademik|scientific|api|docs|dokuman\w*)\b/.test(q);
 const weights=history?[.35,.2,.2,0,.1,.15]:news?[.25,.15,.15,.25,.1,.1]:primary?[.3,.3,.15,.05,.1,.1]:[.3,.2,.15,.15,.1,.1];
 const host=new URL(row.url).hostname;
 const trusted=kind==="PRIMARY"||kind==="ACADEMIC"||kind==="GOVERNMENT"||
   (kind==="OFFICIAL"&&/(?:^|\.)(?:uefa\.com|fifa\.com|who\.int|un\.org|europa\.eu|rfc-editor\.org|python\.org|nodejs\.org|openai\.com|github\.com|microsoft\.com|nvidia\.com|amd\.com|apple\.com)$/.test(host))||
   (kind==="DOCUMENTATION"&&/(?:^|\.)(?:mozilla\.org|python\.org|microsoft\.com|openai\.com|nextjs\.org)$/.test(new URL(row.url).hostname));
 const age=(now-Date.parse(row.publishedAt??""))/86400000;
 const tokens=words(text),terms=words(query);
 const relevance=overlap(terms,words(row.title+" "+text));
 const match=peers.some(p=>{
  if(p===row||!p.excerpt||tokens.length<6||!terms.length)return false;
  const host=(s:WebSource)=>new URL(s.url).hostname.replace(/^www\./,"");
  // Related subdomains and syndicated copies do not establish independence.
  const family=(s:WebSource)=>host(s).split(".").slice(-2).join(".");
  if(family(p)===family(row)||p.publisherHost&&p.publisherHost===row.publisherHost||foldIntent(p.title)===foldIntent(row.title))return false;
  if(negative(text)!==negative(p.excerpt)||numbers(text).join("|")!==numbers(p.excerpt).join("|"))return false;
  const other=words(p.excerpt),common=overlap(tokens,other);
  return common>=.3&&common<.8&&overlap(other,tokens)<.8&&overlap(terms,other)>=.5;
 });
 const authority = trusted ? 1 : kind === "UNKNOWN" ? 0.25 : 0.45;
 const freshness=age>=0?1/(1+age/(news?2:120)):0;
 const factors=[relevance,authority,Math.min(1,tokens.length/25),freshness,match?1:0,Math.min(1,text.length/600)];
 const penalty=/sponsored|advertorial|sponsorlu|buy now|hemen satin al/i.test(foldIntent(row.title+" "+text)) ? 0.4 : 0;
 return {kind,weights,factors,relevance,authority,freshness,corroborated:match,score:Math.max(0,factors.reduce((sum,f,i)=>sum+f*weights[i],0)-penalty)};
}
export function rankEvidence(rows:WebSource[],query:string,bonus:ReadonlyMap<string,number>){
 const now=Date.now();
 return rows.filter(row=>!unsafeEvidence(row)).map(row=>({row,value:sourceQuality(row,query,rows,now).score+(bonus.get(researchUrlKey(row.url)??"")??0)/100}))
 .sort((a,b)=>b.value-a.value).map(x=>x.row);
}
const numbers=(text:string)=>text.match(/\d+(?:[.,]\d+)*/g)??[];
const negative=(text:string)=>/\b(?:not|never|false|degil|yok|desteklemiyor)\b/.test(foldIntent(text));
const normalized=(s:string)=>foldIntent(s).trim().replace(/[.!?]+$/,"").replace(/\s+/g," ");
const shape=(s:string)=>s.replace(/\d+(?:[.,]\d+)*/g,"#");
const positive=(s:string)=>s.replace(/\b(?:not|never|degil)\b\s*/g,"").trim();
function conflicting(a:string,b:string){
 if(negative(a)!==negative(b)&&positive(a)===positive(b))return true;
 const left=numbers(a),right=numbers(b);
 // One amount in the same unit and period. A year or a multi-value table
 // alone cannot establish disagreement between the two sources.
 return left.length===1&&right.length===1&&!/^(?:19|20)\d{2}$/.test(left[0])&&
  !/^(?:19|20)\d{2}$/.test(right[0])&&shape(a)===shape(b)&&distinctAmounts(left[0],right[0]);
}
function distinctAmounts(left:string,right:string){
 // Ambiguous thousands separators and equivalent decimal spellings require review.
 if([left,right].some(x=>!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(x)))return false;
 return Number(left.replace(",","."))!==Number(right.replace(",","."));
}
function passagesForReview(rows:readonly WebSource[]){
 // Never let dropping an invalid source renumber a later citation.
 return rows.slice(0,6).map(raw=>{
  const row=sanitizeWebSources([raw])[0];
  const excerpt=row&&!unsafeEvidence(row)?row.excerpt??"":"";
  return {excerpt,parts:evidenceSentences(excerpt).slice(0,32).map(normalized)};
 });
}

/** Only report source positions. Do not promote arbitrary text into an
 * instruction or turn a lexical mismatch into a claim about which side won. */
export function evidenceConflicts(rows:readonly WebSource[]){
 const groups=new Map<string,Array<{id:number;text:string}>>();
 const pairs=new Set<string>();
 passagesForReview(rows).forEach(({parts},index)=>{
  for(const text of parts){
   if(words(text).length<2)continue;
   const key=shape(positive(text));
   const group=groups.get(key)??[];
   for(const other of group){
    if(other.id!==index+1&&conflicting(other.text,text))pairs.add(other.id+"–"+(index+1));
   }
   group.push({id:index+1,text});
   groups.set(key,group);
  }
 });
 return [...pairs];
}

export function verifyClaims(answer:string,rows:readonly WebSource[]){
 const passages=passagesForReview(rows);
 return [...citedStatements(answer,passages.length)].slice(0,64).map(({statement,ids,unresolved})=>{
  const terms=words(statement),claim=normalized(statement),values=numbers(claim);
  const checks=passages.map(({excerpt,parts},i)=>{
   const related=terms.length>=2&&overlap(terms,words(excerpt))>=.7;
   const inconsistent=related&&parts.some(text=>conflicting(claim,text));
   const exact=claim.length>5&&parts.some(text=>claim===text||
    (!values.length&&text.startsWith(claim+" ")&&/^ is \d+(?:[.,]\d+)?(?: (?:usd|eur|try|tl))?$/.test(text.slice(claim.length))));
   return {id:i+1,related,inconsistent,exact:exact&&!inconsistent};
  });
  const cited=checks.filter(x=>ids.includes(x.id));
  const conflicts=checks.filter(x=>x.inconsistent).map(x=>x.id);
  const status:"INSUFFICIENT_EVIDENCE"|"CONTRADICTED"|"SUPPORTED"|"PARTIALLY_SUPPORTED"=unresolved||!ids.length?"INSUFFICIENT_EVIDENCE":conflicts.length?"CONTRADICTED":
    cited.every(x=>x.exact)?"SUPPORTED":cited.some(x=>x.related)?"PARTIALLY_SUPPORTED":"INSUFFICIENT_EVIDENCE";
  return {statement,ids,conflicts,status};
 });
}
