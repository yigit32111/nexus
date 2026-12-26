import {unsafeEvidence} from "./evidence-safety.ts";
import type {WebSource as SearchResult} from "./web-source.ts";
import {researchUrlKey,sanitizeWebSources} from "./web-source.ts";
/** RRF (k=60), adapted to a small metasearch candidate pool.
 * Each provider list contributes at most once per canonical document.
 * The bounded bonus is a ranking signal only; agreement is not corroboration.
 * A stronger passage replaces a weaker copy, without inventing new content. */
export function fuseResearchRanks(groups:readonly (readonly SearchResult[])[]){
 const entries=new Map<string,{row:SearchResult;score:number;order:number}>();
 const strength=(s:SearchResult)=>(s.coverage?.startsWith("Resmî")?3000:s.coverage?.includes("sayfa")?2000:s.coverage?.includes("RSS")?0:1000)+Math.min(s.excerpt?.length??0,1000);
 let order=0,duplicates=0;
 for(const group of groups.slice(0,8)){
  const seen=new Set<string>();
  group.slice(0,40).forEach((raw,i)=>{
   const row=sanitizeWebSources([raw])[0],key=row&&researchUrlKey(row.url);
   if(!row||!key||unsafeEvidence(row))return;
   const repeated=seen.has(key);
   seen.add(key);
   const previous=entries.get(key),score=1/(60+i+1);
   if(previous){
    duplicates++;
    if(!repeated)previous.score+=score;
    const prior=previous.row;
    // Keep the passage and its provenance together when one copy is just a title.
    const best=!!row.excerpt!==!!prior.excerpt?(row.excerpt?row:prior):strength(row)>strength(prior)?row:prior;
    previous.row={...best,publishedAt:best.publishedAt||prior.publishedAt||row.publishedAt};
   }
   else entries.set(key,{row,score,order:order++});
  });
 }
 const sorted=[...entries.entries()].sort((a,b)=>b[1].score-a[1].score||a[1].order-b[1].order);
 return {duplicates,rows:sorted.map(([,v])=>v.row),bonus:new Map(sorted.map(([k,v])=>[k,Math.min(6,v.score*122)]))};
}
