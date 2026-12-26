import {requestedPublishers} from "./research-grounding.ts";
import {boundedText,generalSearchTerms,generalSourceDomains,type SearchResult,type ResearchTopic} from "./chat-web-research.ts";
import {safeResearchUrl} from "./web-source.ts";
import {researchWindow,filterDatedNews,providerPublicationDay,newsSearchQuery,researchFreshnessHours} from "./news-freshness.ts";

type ResearchRequest={onCredits?:(credits:number)=>void;onEmpty?:()=>void;candidateLimit?:number;query:string;topic:ResearchTopic;fresh:boolean;newsWindow?:"day"|"week";manual?:boolean};
const normalize=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
const clean=(s:string)=>s.replace(/<[^>]{0,300}>/g," ").replace(/[\u0000-\u001f\u007f]/g," ").replace(/\s+/g," ").trim();
const words=(s:string)=>new Set(normalize(s).match(/[\p{L}\p{N}]{3,}/gu)||[]);
function scoreText(text:string,terms:Set<string>){
 const norm=normalize(text);
 return [...terms].reduce((sum,t)=>sum+(norm.includes(t)?1:0),0);
}
// Provider retrieval is model-neutral. No conversation history, memory or files.
export function searchPlan(request:ResearchRequest,now=new Date()){
 const domains=generalSourceDomains(request.query);
 const window=researchWindow(request);
 const official=!window&&request.topic==="general"?requestedPublishers(request.query):[];
 const freshness=researchFreshnessHours(request,now);
 return {
  query:window?newsSearchQuery(request.query,window,now):request.query.trim(),
  search_depth:"basic",max_results:Math.min(window?20:request.manual?12:8,request.candidateLimit??20),chunks_per_source:3,
  topic:window||request.topic==="news"?"news":"general",
  auto_parameters:false,include_answer:false,include_images:false,include_raw_content:window||request.manual?false:"text",
  include_published_date:true,include_usage:true,safe_search:true,filter_by_language:false,
  ...(freshness!==undefined&&!request.manual?{max_age_hours:freshness}:{}),
  ...(window?{time_range:window,filter_by_published_date:true}:{}),
  ...(official.length?{include_domains:official}:domains.length&&!request.manual?{include_domains:domains,include_domains_mode:"prefer"}:{})
 };
}
export function relevantPassages(raw:string,summary:string,query:string):string{
 const text=clean(raw.slice(0,80000)),snippet=clean(summary).slice(0,350);
 const terms=words(generalSearchTerms(query).join(" ")+" "+snippet);
 if(!text)return clean(summary).slice(0,1000);
 const chunks:Array<{text:string;score:number;pos:number}>=[];
 for(let i=0;i<text.length;i+=330){
  const end=Math.min(i+440,text.length);
  const part=text.slice(i,end).trim();
  chunks.push({text:part,score:scoreText(part,terms),pos:i});
 }
 const chosen=chunks.sort((a,b)=>b.score-a.score||a.pos-b.pos).slice(0,2).sort((a,b)=>a.pos-b.pos);
 return [snippet,...chosen.map(c=>c.text)].filter(Boolean).join(" … ").slice(0,1000);
}
export function parseTavilyResults(data:unknown,query:string,now=new Date()):SearchResult[]{
 const rows=(data as {results?:unknown}|null)?.results;
 if(!Array.isArray(rows))return [];
 const seen=new Set<string>();
 return rows.slice(0,20).flatMap(row=>{
  const url=safeResearchUrl(row?.url);
  if(!url||seen.has(url)||typeof row?.title!=="string"||!row.title.trim())return [];
  if(typeof row.score==="number"&&(!Number.isFinite(row.score)||row.score<0.2))return [];
  const content=typeof row.content==="string"?row.content:"";
  const raw=typeof row.raw_content==="string"?row.raw_content:"";
  const excerpt=relevantPassages(raw,content,query);
  if(!excerpt)return [];
  seen.add(url);
  const publishedAt=providerPublicationDay(row.published_date,now);
  return [{title:clean(row.title).slice(0,180),url,excerpt,publisherHost:new URL(url).hostname,publishedAt,
    coverage:raw.trim()?"Tavily sayfa içeriğinden ilgili alıntılar":"Tavily arama alıntısı"}];
 });
}
export async function tavilySearch(request:ResearchRequest,signal:AbortSignal,fetcher=fetch,key=process.env.TAVILY_API_KEY?.trim(),enabled=process.env.NEXUS_TAVILY_ENABLED==="true"):Promise<SearchResult[]>{
 if(!enabled||!key||!request.query.trim()||request.query.length>250)return [];
 const readSignal=AbortSignal.any([signal,AbortSignal.timeout(12000)]);
 const response=await fetcher("https://api.tavily.com/search",{
  method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},
  body:JSON.stringify(searchPlan(request)),redirect:"error",cache:"no-store",
  signal:readSignal
 });
 const raw=await boundedText(response,2_000_000,false,readSignal);
 const payload=raw?JSON.parse(raw):null;
 if(response.ok&&Number.isFinite(payload?.usage?.credits)&&payload.usage.credits>=0&&payload.usage.credits<=1000000)
  request.onCredits?.(payload.usage.credits);
 if(response.ok&&Array.isArray(payload?.results)&&!payload.results.length&&!payload.error)request.onEmpty?.();
 if(request.onCredits&&(!Array.isArray(payload?.results)||payload.error))throw Error("invalid search response");
 const rows=payload?parseTavilyResults(payload,request.query):[];
 const window=researchWindow(request);
 return window?filterDatedNews(rows,window):rows;
}
