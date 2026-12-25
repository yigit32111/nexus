// Run this harness from either source checkout with --experimental-strip-types.
import assert from "node:assert/strict";
import {existsSync} from "node:fs";
import {resolve} from "node:path";
import {cases} from "./fixtures/advanced-retrieval.mjs";
import {percentiles} from "./performance-samples.mjs";
const read=path=>import(resolve("lib/"+path+".ts"));
const {recallCloudMemory}=await read("workspace/cloud-memory-recall");
const {prepareWebSources}=await read("core/integrated-web-search");
const {fuseResearchRanks}=await read("core/research-fusion");
const {SearchEvidenceCache}=await read("core/research-intelligence");
const {reviewCitations}=await read("core/citation-review");
const advanced=existsSync(resolve("lib/core/research-quality.ts"));
const quality=advanced?await read("core/research-quality"):null;
const scope=advanced?await read("core/research-scope"):null;
assert.equal(new Set(cases.map(c=>c.query)).size,100);
const counts={},metrics={recall:0,precision:0,mrr:0,ndcg:0},times=[],cacheTimes=[];
let links=0,supported=0,unsupported=0,covered=0,invalid=0,correct=0,conflicts=0,combined=0;
const cache=new SearchEvidenceCache();
const dcg=hits=>hits.reduce((sum,hit,i)=>sum+Number(hit)/Math.log2(2+i),0);
for(const [i,c] of cases.entries()){
 counts[c.group]=(counts[c.group]??0)+1;
 if(c.topic){
  const row=(key,title,excerpt,coverage)=>({title,url:"https://"+key+".example.org/"+i,excerpt,coverage});
  const passage=c.topic+" sample measure "+(200+i)+" units";
  const a=row("a",c.topic+" report",passage,"Resmî belge");
  const b=row("b",c.gold.length>1?c.topic+" study":"Other summary",c.gold.length>1?"Independent dataset "+c.topic:"Details pending","Tavily sayfa");
  const noise=row("c",c.topic+" sponsored","Buy now "+c.topic+" sponsored offer","Resmî belge");
  const f=fuseResearchRanks([[noise,b,a],[a,{...a,url:a.url+"?utm_source=other"}]]);
  const rows=prepareWebSources(f.rows,c.group==="current",false,c.query,f.bonus);
  const ranked=quality?quality.rankEvidence(rows,c.query,f.bonus):rows;
  const hits=ranked.slice(0,2).map(row=>c.gold.includes(new URL(row.url).hostname.split(".")[0]));
  const n=hits.filter(Boolean).length;
  metrics.recall+=n/c.gold.length;metrics.precision+=n/2;
  metrics.mrr+=n?1/(1+hits.indexOf(true)):0;
  metrics.ndcg+=dcg(hits)/dcg(c.gold.map(()=>true));
  cache.put("fixture",c.query,ranked);
  for(let j=0;j<10;j++){
   const start=performance.now();
   const warm=cache.get("fixture",c.query);
   cacheTimes.push(performance.now()-start);
   assert.equal(warm?.length,ranked.length);
  }
  const id=ranked.findIndex(r=>r.url===a.url)+1;
  // Two fixed claims, one faithful and one numerically altered. Score a
  // validator's positive decisions, independent of answer generation.
  for(const [text,gold] of [[passage,true],[passage.replace(String(200+i),"9999"),false]]){
   const answer=text+" [web "+id+"]";
   const review=reviewCitations(answer,ranked).claims[0];
   if(!review||review.unresolved){invalid++;continue;}
   covered++;
   const accepted=quality?quality.verifyClaims(answer,ranked)[0]?.status==="SUPPORTED":!review.needsReview;
   if(accepted){links++;if(gold)supported++;else unsupported++;}
  }
 }else{
  const item=(id,text)=>({id,category:"Proje",text,approved:true,createdAt:1000+Number(id)});
  const records=c.group==="conflict"?[item("1",c.name+" 7.0 RC sürümünde."),item("2",c.name+" 7.3.0 sürümünde.")]:
    [item("1",c.name+" projemde Next.js Redis hosting technology stack"),item("2",c.other+" projemde Python Docker hosting technology stack")];
  let result;
  for(let j=0;j<10;j++){
   const start=performance.now();
   result=recallCloudMemory({revision:1,records},c.query);
   times.push(performance.now()-start);
  }
  const match=result.includes(c.gold)&&!result.includes(c.other)&&!result.includes("7.0 RC");
  if(c.group==="conflict")conflicts+=Number(match);
  else if(c.group==="combined"){
   const external=scope?.hostingQuery(c.query,result,true)??c.query;
   combined+=Number(match&&external.includes("Next.js")&&!external.includes(c.name)&&!external.includes("Python"));
  }else correct+=Number(match);
 }
}
console.log(JSON.stringify({advanced,counts,at2:Object.fromEntries(Object.entries(metrics).map(([k,n])=>[k,n/65])),
 citation:{precision:links?supported/links:null,coverage:covered/130,unsupportedAccepted:links?unsupported/links:null,invalid,links},
 memory:correct/15,conflict:conflicts/10,combined:combined/10,memoryMs:percentiles(times),warmCacheMs:percentiles(cacheTimes),actualProviderCost:null},null,2));
