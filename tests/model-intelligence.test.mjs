import test from "node:test";
import assert from "node:assert/strict";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {parseModelDecision,applyModelDecision,requestModelDecision,plannerTimeBudget} from "../lib/core/model-intelligence.ts";
const scope={attachments:false,comparison:false,live:false};
const make=(q,prefs={})=>automaticIntelligence(q,prefs,scope);
const decision={research:"multiple",thinking:"deep",workflow:true,cache:false,compress:false};
const route={model:{id:"test/model:free",supported:["response_format","temperature"]},maxPrice:{prompt:0,completion:0,request:0,image:0}};
const payload=(d=decision)=>({model:route.model.id,usage:{cost:0,prompt_tokens:100,completion_tokens:30},choices:[{finish_reason:"stop",message:{content:JSON.stringify(d)}}]});
test("strict decision parser rejects invalid and extra keys",()=>{
 assert.deepEqual(parseModelDecision(JSON.stringify(decision)),decision);
 for(const bad of ["not json",JSON.stringify({...decision,model:"paid"}),JSON.stringify({...decision,thinking:"unlimited"}),JSON.stringify({...decision,cache:"true"}),JSON.stringify({...decision,research:"visit URL"})])assert.equal(parseModelDecision(bad),null);
});
test("model decisions can add research but cannot veto explicit or fresh research intent",()=>{
 const unusual=make("Kopenhag belediyesindeki yeni uygulamalar hakkında bilgi ver");
 assert.equal(unusual.expandResearch,false);
 assert.equal(applyModelDecision(unusual,decision,{},false).expandResearch,true);
 const off=applyModelDecision(make("Bugünkü teknoloji haberleri neler?"),{...decision,research:"none",thinking:"fast"},{},false);
 assert.equal(off.expandResearch,true);assert.equal(off.avoidAutomaticWeb,false);assert.equal(off.thinking,"fast");
});
test("privacy, explicit preferences, attachments, and cache safety remain authoritative",()=>{
 for(const q of ["Benim adım nedir?","a@b.com araştır","Web araması yapma, teknoloji haberleri neler?"]){
  assert.equal(applyModelDecision(make(q),decision,{},false).expandResearch,false);
 }
 assert.equal(make("Benim adım nedir?").plannerAllowed,false);
 assert.equal(applyModelDecision(make("Teknoloji haberleri",{webAccess:false}),decision,{webAccess:false},false).expandResearch,false);
 assert.equal(applyModelDecision(make("Teknoloji haberleri"),decision,{},true).expandResearch,false);
 assert.equal(applyModelDecision(make("Konu"),decision,{thinkingMode:"fast"},false).thinking,"fast");
 assert.equal(applyModelDecision(make("Güncel fiyat nedir?"),{...decision,cache:true},{},false).exactCache,false);
 assert.equal(applyModelDecision(make("Fotosentez nedir?",{webSearch:true}),{...decision,research:"none"},{},false).expandResearch,true);
});
test("real planner request uses bounded zero-price structured chat and only the current query",async()=>{
 let calls=0;
 const result=await requestModelDecision({query:"Merhaba",key:"test-key",route,signal:new AbortController().signal,fetcher:async(url,options)=>{
  calls++;assert.equal(url,"https://openrouter.ai/api/v1/chat/completions");
  const body=JSON.parse(options.body);
  assert.equal(body.model,route.model.id);assert.equal(body.max_completion_tokens,384);assert.equal(body.provider.max_price.prompt,0);assert.equal(body.provider.allow_fallbacks,false);assert.equal(body.response_format.type,"json_object");assert.equal(body.messages.length,2);assert.deepEqual(JSON.parse(body.messages[1].content),{request:"Merhaba"});
  return Response.json(payload());
 }});
 assert.equal(calls,1);assert.deepEqual(result.decision,decision);
});
test("planner refuses a paid route, malformed output, different model or reported charge",async()=>{
 const signal=new AbortController().signal;
 const forbidden=await requestModelDecision({query:"Test",key:"test",route:{...route,maxPrice:{...route.maxPrice,prompt:1}},signal,fetcher:async()=>{throw Error("must not call")}});
 assert.equal(forbidden.status,0);
 for(const data of [{...payload(),model:"other/model"},{...payload(),usage:{cost:0.01}},payload({...decision,unexpected:true})]){
  const result=await requestModelDecision({query:"Test",key:"test",route,signal,fetcher:async()=>Response.json(data)});
  assert.equal(result.decision,null);
 }
 const unavailable=await requestModelDecision({query:"Test",key:"test",route,signal,fetcher:async()=>new Response("",{status:429})});
 assert.equal(unavailable.status,429);assert.equal(unavailable.decision,null);
});

test("5.4 basic education fast path preserves explicit web and changing questions",()=>{
 for(const q of ["Güneş sistemi nedir?","Güneş sistemi hakkında bilgi ver","Fotosentez açıkla"]){
  const p=make(q);assert.equal(p.plannerAllowed,false);assert.equal(p.avoidAutomaticWeb,true);assert.equal(p.expandResearch,false);
 }
 assert.equal(make("Güneş sistemi nedir?",{webSearch:true}).forceWeb,true);
 assert.equal(make("Güneş sistemi nedir?",{webSearch:true}).plannerAllowed,true);
 assert.equal(make("Güneş sisteminin güncel uydu sayısı kaç?").plannerAllowed,true);
 assert.equal(make("Güneş sistemini NASA kaynaklarından araştır").plannerAllowed,true);
 assert.equal(make("Kuantum dolanıklığı nedir?").plannerAllowed,true);
});

test("valid planner JSON without explicit zero cost uses deterministic fallback",async()=>{
 for(const usage of [undefined,{}, {cost:null}, {cost:"0"}, {cost:-1}]){
  const result=await requestModelDecision({query:"Test",key:"fixture",route,signal:new AbortController().signal,fetcher:async()=>Response.json({...payload(),usage})});
  assert.equal(result.decision,null);
  assert.ok(["unknown_cost","unexpected_cost"].includes(result.reason));
 }
 const result=await requestModelDecision({query:"Test",key:"fixture",route,signal:new AbortController().signal,fetcher:async()=>Response.json(payload())});
 assert.deepEqual(result.decision,decision);
});

test("planner aborts stalled response bodies without awaiting cancellation",{timeout:1000},async()=>{
 const ac=new AbortController();let cancelled=false;
 const body=new ReadableStream({start(c){c.enqueue(new TextEncoder().encode('{"incomplete":'));},cancel(){cancelled=true;return new Promise(()=>{});}});
 const result=requestModelDecision({query:"Test",key:"fixture",route,signal:ac.signal,fetcher:async()=>new Response(body)});
 queueMicrotask(()=>ac.abort());
 const value=await result;assert.equal(value.decision,null);assert.equal(value.reason,"aborted");assert.equal(cancelled,true);
});
test("planner HTTP failure does not wait on stalled body cancellation",{timeout:1000},async()=>{
 let cancelled=false;const body=new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}});
 const result=await requestModelDecision({query:"Test",key:"fixture",route,signal:new AbortController().signal,fetcher:async()=>new Response(body,{status:503})});
 assert.equal(result.reason,"provider_error");assert.equal(cancelled,true);
});

test("optional planning has a bounded profile-specific latency budget",()=>{
 assert.equal(plannerTimeBudget("fast"),2500);
 assert.equal(plannerTimeBudget("balanced"),4500);
 assert.equal(plannerTimeBudget("deep"),8000);
 assert.equal(plannerTimeBudget("invalid"),4500);
});
test("planner abort releases header wait even if the transport ignores signals",{timeout:1000},async()=>{
 const controller=new AbortController();
 const pending=requestModelDecision({query:"Test",key:"fixture",route,profile:"fast",signal:controller.signal,fetcher:()=>new Promise(()=>{})});
 queueMicrotask(()=>controller.abort());
 const result=await pending;assert.equal(result.reason,"aborted");assert.equal(result.decision,null);
});
