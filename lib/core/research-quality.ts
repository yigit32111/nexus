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
 const trusted=kind==="PRIMARY"||kind==="ACADEMIC"||kind==="OFFICIAL"||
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
 const factors=[relevance,authority,Math.min(1,tokens.length/25),
   age>=0?1/(1+age/(news?2:120)):0,match?1:0,Math.min(1,text.length/600)];
 const penalty=/sponsored|advertorial|sponsorlu|buy now|hemen satin al/i.test(foldIntent(row.title+" "+text)) ? 0.4 : 0;
 return {kind,weights,factors,score:Math.max(0,factors.reduce((sum,f,i)=>sum+f*weights[i],0)-penalty)};
}
export function rankEvidence(rows:WebSource[],query:string,bonus:ReadonlyMap<string,number>){
 const now=Date.now();
 return rows.map(row=>({row,value:sourceQuality(row,query,rows,now).score+(bonus.get(researchUrlKey(row.url)??"")??0)/100}))
 .sort((a,b)=>b.value-a.value).map(x=>x.row);
}
const numbers=(text:string)=>text.match(/\d+(?:[.,]\d+)*/g)??[];
const negative=(text:string)=>/\b(?:not|never|false|degil|yok|desteklemiyor)\b/.test(foldIntent(text));
const normalized=(s:string)=>foldIntent(s).trim().replace(/[.!?]+$/,"").replace(/\s+/g," ");
const shape=(s:string)=>s.replace(/\d+(?:[.,]\d+)*/g,"#");
const positive=(s:string)=>s.replace(/\b(?:not|never|degil)\b\s*/g,"").trim();
function distinctAmounts(left:string,right:string){
 // Ambiguous thousands separators and equivalent decimal spellings require review.
 if([left,right].some(x=>!/^\d{1,12}(?:[.,]\d{1,2})?$/.test(x)))return false;
 return Number(left.replace(",","."))!==Number(right.replace(",","."));
}
export function verifyClaims(answer:string,rows:readonly WebSource[]){
 // Validate independently so an invalid row cannot renumber a later citation.
 const passages=rows.slice(0,6).map(raw=>{
  const excerpt=sanitizeWebSources([raw])[0]?.excerpt??"";
  return {excerpt,parts:evidenceSentences(excerpt).slice(0,32).map(normalized)};
 });
 return [...citedStatements(answer,passages.length)].slice(0,64).map(({statement,ids,unresolved})=>{
  const terms=words(statement),claim=normalized(statement),values=numbers(claim);
  const checks=passages.map(({excerpt,parts},i)=>{
   const related=terms.length>=2&&overlap(terms,words(excerpt))>=.7;
   const inconsistent=related&&parts.some(text=>{
    if(negative(claim)!==negative(text)&&positive(claim)===positive(text))return true;
    const actual=numbers(text);
    return values.length===1&&actual.length===1&&shape(claim)===shape(text)&&distinctAmounts(values[0],actual[0]);
   });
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
