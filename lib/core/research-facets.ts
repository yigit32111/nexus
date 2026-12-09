import {generalSearchTerms,generalTermMatch,generalSourceDomains,type SearchResult} from "./chat-web-research.ts";
import {safeResearchUrl,researchUrlKey} from "./web-source.ts";
const norm=(s:string)=>s.toLocaleLowerCase("tr-TR").replaceAll("ı","i").normalize("NFKD").replace(/\p{M}/gu,"");
type Facet={id:string;ask:RegExp;evidence:RegExp;search:string};
const definitions:readonly Facet[]=[
 {id:"pricing",ask:/\b(?:fiyat\w*|ucret\w*|maliyet\w*|pricing|price\w*|cost\w*)\b/u,evidence:/\b(?:fiyat\w*|ucret\w*|maliyet\w*|pricing|price\w*|cost\w*|per million tokens)\b/u,search:"pricing"},
 {id:"context",ask:/\b(?:baglam\w*|context window\w*|context length|context limit\w*)\b/u,evidence:/\b(?:baglam\w*|context window\w*|context length|context limit\w*|context size|maximum context)\b/u,search:"context window"},
 {id:"performance",ask:/\b(?:performans\w*|benchmark\w*|performance|latency|gecikme\w*)\b/u,evidence:/\b(?:performans\w*|benchmark\w*|performance|latency|gecikme\w*|tokens per second|throughput)\b/u,search:"performance benchmark"},
 {id:"release",ask:/\b(?:cikis tarihi|yayin tarihi|release date|launch date)\b/u,evidence:/\b(?:cikis tarihi|yayin tarihi|release date|released|announced|launch date|launched|duyuruldu|yayimlandi)\b/u,search:"release date"},
];
export type MissingFacet={facet:string;entity:string|null;search:string};
export type FacetAssessment={requested:number;covered:number;missing:MissingFacet[]};
/** Evidence coverage is a lexical diagnostic, not a fact or entailment check.
 * For comparisons of recognized providers, a source must mention the entity
 * and requested dimension together. Publisher labels and headlines alone do
 * not establish support. Arbitrary names and factual claims are never invented. */
function targets(query:string){
 const q=norm(query);
 const selected=definitions.filter(f=>f.ask.test(q));
 const comparison=/\b(?:karsilastir\w*|compare\w*|versus|vs|farklari|hangisi)\b/u.test(q);
 const entities=comparison?[...new Map(generalSearchTerms(query).filter(t=>generalSourceDomains(t).length).map(t=>[norm(t),t])).values()].slice(0,4):[];
 return selected.flatMap(f=>(entities.length>=2?entities:[null]).map(entity=>({f,entity})));
}
function qualifies(row:SearchResult,f:Facet,entity:string|null){
 if(!safeResearchUrl(row.url)||!row.excerpt||row.excerpt.length<80||row.coverage==="Yayıncının RSS haber özeti"||row.coverage==="Haber başlığı (tam metin değil)")return false;
 const text=norm(row.excerpt);
 if(!f.evidence.test(text))return false;
 return !entity||generalTermMatch(entity,norm(row.title+" "+row.excerpt));
}
export function assessRequestedFacets(query:string,rows:readonly SearchResult[]):FacetAssessment{
 const wanted=targets(query);
 const missing=wanted.filter(({f,entity})=>!rows.slice(0,12).some(row=>qualifies(row,f,entity))).map(({f,entity})=>({facet:f.id,entity,search:f.search}));
 return {requested:wanted.length,covered:wanted.length-missing.length,missing};
}
/** At most one existing follow-up pass. Fixed dimension synonyms and original
 * query terms only; no text from a retrieved page is sent as a new query. */
export function focusedFacetQuery(query:string,coverage:FacetAssessment):string|null{
 if(!coverage.missing.length)return null;
 const missingEntities=coverage.missing.flatMap(x=>x.entity?[x.entity]:[]);
 const original=generalSearchTerms(query);
 const years=query.match(/\b(?:19|20)\d{2}\b/gu)||[];
 const focus=coverage.missing.map(x=>x.search);
 const seen=new Set<string>();
 const parts=[...missingEntities,...focus,...years,...original].filter(t=>{const k=norm(t);if(seen.has(k))return false;seen.add(k);return true;});
 return parts.join(" ").slice(0,250).trim()||null;
}
/** Only a small score bonus, never a replacement for relevance, provenance or
 * date filtering. Prefer evidence for scarce requested dimensions. */
export function facetCoverageBonus(query:string,rows:readonly SearchResult[]):ReadonlyMap<string,number>{
 const wanted=targets(query);
 const result=new Map<string,number>();
 if(!wanted.length)return result;
 for(const {f,entity} of wanted){
  const matches=rows.slice(0,12).filter(row=>qualifies(row,f,entity));
  for(const row of matches){
   const key=researchUrlKey(row.url);
   if(key)result.set(key,Math.min(6,(result.get(key)??0)+3/matches.length));
  }
 }
 return result;
}
