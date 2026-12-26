import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {sharedResearchAllowed,distributedResearchCache} from "../lib/core/distributed-research-cache.ts";
import {distributedResponseCache} from "../lib/core/distributed-response-cache.ts";
import {inspectCoreEnv} from "../scripts/check-env.mjs";
const account="01234567-89ab-cdef-0123-456789abcdef",other="01234567-89ab-cdef-0123-456789abcdee";
const query="Webde atom nedir?";
const request={query,topic:"general",fresh:false,manual:true};
const turns=[{role:"user",content:query}];
const env={NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED:"true",NEXUS_CACHE_REDIS_REST_URL:"https://cache-fixture.upstash.io",NEXUS_CACHE_REDIS_REST_TOKEN:"fixture-cache-token",NEXUS_CACHE_ENCRYPTION_KEY:"b".repeat(64)};
test("shared research scope accepts only an isolated explicit stable definition",()=>{
 assert.equal(sharedResearchAllowed(request,query,turns),true);
 for(const change of [{fresh:true},{topic:"match"},{topic:"news"},{newsWindow:"day"},{manual:false},{query:"atom"}])assert.equal(sharedResearchAllowed({...request,...change},query,turns),false);
 for(const q of ["Webde bugün atom nedir?","Webde GPT modeli nedir?","Webde benim hesabım nedir?","Webde atom nedir?\n"])assert.equal(sharedResearchAllowed({...request,query:q},q,[{role:"user",content:q}]),false);
 assert.equal(sharedResearchAllowed(request,query,[{role:"assistant",content:"Earlier"},...turns]),false);
});
test("encrypted research uses independent namespace, sanitized sources and separate accounts",async()=>{
 const data=new Map(),signal=new AbortController().signal;
 const fetcher=async(url,init)=>{
  assert.ok(!init.body.includes("Atom kaynağı"));
  const [op,key,value,px,ttl]=JSON.parse(init.body);
  if(op==="SET"){assert.equal(px,"PX");assert.equal(ttl,"120000");data.set(key,value);return Response.json({result:"OK"});}
  return Response.json({result:data.get(key)??null});
 };
 const a=distributedResearchCache(env,account,query,signal,fetcher),b=distributedResearchCache(env,other,query,signal,fetcher);
 assert.ok(a&&b);
 assert.equal(await a.put([{title:"Atom kaynağı",url:"https://example.org/atom",excerpt:"Örnek"},{title:"Unsafe",url:"javascript:alert(1)"}]),true);
 assert.equal((await a.get()).length,1);
 assert.equal((await a.get())[0].publisherHost,"example.org");
 assert.equal(await b.get(),undefined);
 assert.ok([...data.keys()].every(k=>k.startsWith("nexus:research:v1:")));
 const response=distributedResponseCache({...env,NEXUS_DISTRIBUTED_CACHE_ENABLED:"true"},account,"a".repeat(64),signal,fetcher);
 assert.equal(await response.get(),undefined);
 assert.equal(distributedResearchCache({...env,NEXUS_DISTRIBUTED_RESEARCH_CACHE_ENABLED:"false"},account,query,signal,fetcher),undefined);
});
test("research quota precedes shared lookup and fresh research bypasses cache",()=>{
 const route=readFileSync(new URL("../lib/chat/server/routing.ts",import.meta.url),"utf8");
 const start=route.indexOf("const researchStarted=Date.now()");
 const quota=route.indexOf('reserveRequest(user.id,"chat",0)',start);
 const eligibility=route.indexOf("const useCache=intelligence.searchCache",quota);
 const shared=route.indexOf("const sharedEvidence=useCache",eligibility);
 const call=route.indexOf("await gatherEvidence(",shared);
 const gather=readFileSync(new URL("../lib/chat/research-orchestrator.ts",import.meta.url),"utf8");
 assert.ok(call>shared);
 const read=gather.indexOf("await sharedEvidence?.get()");
 const search=gather.indexOf("await integratedSearch(research,signal)",read);
 assert.ok(start>=0&&start<quota&&quota<eligibility&&eligibility<shared&&read>=0&&read<search);
 assert.match(route,/!research.fresh && !research.newsWindow/);
 assert.match(route,/preferences.searchCache===true&&preferences.webSearch===true&&memoryMode==="off"/);
 const base={NEXT_PUBLIC_SUPABASE_URL:"https://example.supabase.co",NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"fixture"};
 assert.deepEqual(inspectCoreEnv({...base,...env}),[]);
 assert.ok(inspectCoreEnv({...base,...env,NEXUS_CACHE_ENCRYPTION_KEY:""}).some(x=>x.includes("32-byte hex")));
});
