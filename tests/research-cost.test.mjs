import test from "node:test";
import assert from "node:assert/strict";
import {searchPolicy} from "../lib/core/research-provider.ts";
import {integratedSearch} from "../lib/core/integrated-web-search.ts";
import {embeddingEstimate,observeRetrieval,retrievalSummary} from "../lib/chat/retrieval-metrics.ts";
import {semanticMemory} from "../lib/providers/openai-memory.ts";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const keys={NEXUS_TAVILY_ENABLED:"true",TAVILY_API_KEY:"synthetic",BRAVE_SEARCH_API_KEY:"synthetic"};
const priced={...keys,NEXUS_TAVILY_BASIC_MICRO_USD:"400",NEXUS_BRAVE_CONTEXT_MICRO_USD:"250"};
const cap=(value,env=priced)=>searchPolicy({...env,NEXUS_RESEARCH_BUDGET_MICRO_USD:value});
const signal=new AbortController().signal;
test("only configured adapters are priced and a cap excludes unknown native charges",()=>{
 assert.equal(searchPolicy(keys).provider,"tavily");
 assert.equal(searchPolicy(priced).provider,"brave");
 assert.equal(cap("500").keyedRounds,2);
 assert.equal(cap("499").keyedRounds,1);
 assert.equal(cap("249").provider,"public");
 assert.equal(cap("500",keys).provider,"public");
 assert.equal(cap("500",{...priced,BRAVE_SEARCH_API_KEY:" "}).provider,"tavily");
 assert.equal(cap("500",{...priced,NEXUS_TAVILY_ENABLED:"false",BRAVE_SEARCH_API_KEY:""}).provider,"public");
 for(const value of ["0","-1","garbage","0.5","1e20"]){
  assert.equal(cap(value).keyedRounds,0);
  assert.equal(cap(value).allowNative,false);
 }
 assert.notEqual(cap("300").cacheScope,cap("700").cacheScope);
});
test("preflight rejects unsafe price formats without echoing raw values",()=>{
 const env={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture",NEXUS_ADVANCED_RESEARCH:"true",NEXUS_RESEARCH_BUDGET_MICRO_USD:"0"};
 assert.deepEqual(inspectCoreEnv(env),[]);
 assert.ok(inspectCoreEnv({...env,NEXUS_ADVANCED_RESEARCH:"false"}).length);
 const bad=inspectCoreEnv({...env,NEXUS_EMBEDDING_MICRO_USD_PER_MILLION:"not-a-price"});
 assert.ok(bad.length&&!bad.join().includes("not-a-price"));
});
test("mode budget prevents network dispatch and eligible adapter reports usage without queries",async()=>{
 const calls=[],observations=[];
 const fetcher=async url=>{
  const host=new URL(url).hostname;
  if(host==="api.tavily.com"){calls.push(host);return Response.json({results:[],usage:{credits:1}});}
  if(host==="api.search.brave.com"){calls.push(host);return Response.json({grounding:{generic:[]}});}
  return new Response(null,{status:503});
 };
 const run=policy=>integratedSearch({policy,mode:"QUICK",fresh:false,query:"Astronomy",topic:"general",observe:s=>observations.push(s)},signal,fetcher,"synthetic","synthetic",true);
 await run(cap("0"));assert.deepEqual(calls,[]);
 await run(cap("300"));assert.deepEqual(calls,["api.search.brave.com"]);
 await run(cap("400",{...priced,BRAVE_SEARCH_API_KEY:""}));
 assert.deepEqual(calls,["api.search.brave.com","api.tavily.com"]);
 assert.equal(observations[1].credits,1);
 assert.equal(observations[1].estimatedMicroUsd,400);
 assert.ok(!JSON.stringify(observations).includes("Astronomy"));
 for(const sample of observations)observeRetrieval(sample);
 observeRetrieval({kind:"provider",ms:1,estimatedMicroUsd:null,failed:true});
 const row=retrievalSummary().find(r=>r.kind==="provider");
 assert.equal(row.priced,2);assert.equal(row.attempts,3);
 assert.equal(row.estimatedMicroUsd,650);assert.equal(row.errorRate,1/3);
 assert.equal(row.credits,1);
});
test("embedding provider token count is observed only on a valid response and prices remain optional",async()=>{
 const data=[0,1].map(index=>({index,embedding:Array(256).fill(.1)}));
 const samples=[];
 const current="• [Tercih] Kısa yanıt";
 await semanticMemory({saved:[{text:"Kısa yanıt",category:"Tercih",approved:true}],current,query:"Kısa yanıt",key:"fixture",signal,
  reserve:async()=>true,observe:s=>samples.push(s),fetcher:async()=>Response.json({model:"text-embedding-3-small",data,usage:{total_tokens:125}})});
 assert.equal(samples[0].tokens,125);
 assert.equal(samples[0].failed,false);
 assert.equal(embeddingEstimate(125,"20000"),2.5);
 assert.equal(embeddingEstimate(125,undefined),null);
 assert.equal(embeddingEstimate(undefined,"20000"),null);
 assert.ok(!JSON.stringify(samples).includes("Kısa"));
});

import {nativeResearch} from "../lib/core/native-research.ts";
import {build} from "esbuild";
test("native JSON bounds and billing observations do not leak content",async()=>{
 const payload={choices:[{message:{annotations:[{type:"url_citation",url_citation:{url:"https://example.org",title:"Topic",content:"Excerpt"}}]}}],usage:{cost:.003}};
 const results=[];
 const run=response=>nativeResearch("public question",signal,async()=>response,"fixture","example/fixture",(_ms,failed,cost)=>results.push({failed,cost}));
 assert.equal((await run(Response.json(payload))).length,1);
 assert.deepEqual(await run(new Response(JSON.stringify(payload),{headers:{"content-type":"text/html"}})),[]);
 assert.deepEqual(await run(Response.json({...payload,extra:"x".repeat(1000001)})),[]);
 assert.deepEqual(results,[{failed:false,cost:.003},{failed:true,cost:undefined},{failed:true,cost:undefined}]);
});
test("a follow-up obeys the per-turn estimate, avoids unpriced native fallback and still checks quota",async()=>{
 const bundle=await build({stdin:{resolveDir:process.cwd(),contents:'export {gatherEvidence} from "./lib/chat/research-orchestrator"'},
  define:{"process.env":JSON.stringify({NEXUS_TAVILY_ENABLED:"true",TAVILY_API_KEY:"fixture",NEXUS_NATIVE_SEARCH_KEY:"fixture",NEXUS_NATIVE_SEARCH_MODEL:"example/fixture"})},
  banner:{js:"export const network={};const fetch=(...args)=>network.send(...args);"},
  platform:"node",format:"esm",bundle:true,write:false,
  plugins:[{name:"offline",setup(b){
   b.onResolve({filter:/^server-only$/},()=>({path:"empty",namespace:"test"}));
   b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:""}));
  }}]});
 const {gatherEvidence,network}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
 for(const [budget,expected] of [["0",0],["400",1],["800",2]]){
  let dispatched=0,reservations=0,native=0;
  network.send=async url=>{
   if(new URL(url).hostname==="api.tavily.com"){dispatched++;return Response.json({results:[]});}
   if(new URL(url).hostname==="openrouter.ai")native++;
   return new Response(null,{status:503});
  };
  const result=await gatherEvidence({signal,research:{mode:"DEEP",topic:"general",query:"Solar storage technology",fresh:false,policy:cap(budget,{...priced,BRAVE_SEARCH_API_KEY:""})},
    intelligence:{publicShort:true,multiStep:true},userId:"fixture",cacheKey:"fixture",useCache:false,allowNative:true,
    reserve:async()=>{reservations++;return true;}});
  assert.equal(dispatched,expected);
  assert.equal(reservations,1);
  assert.equal(native,0);
  assert.deepEqual(result.webSources,[]);
 }
});
