import {chatPipelineSource} from "./chat-pipeline-source.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {automaticIntelligence} from "../lib/core/automatic-intelligence.ts";
import {modelPriority,routingTask,FREE_MODELS} from "../lib/core/plans.ts";
import {chooseModel} from "../lib/core/model-policy.ts";
import {streamedTokenRate} from "../lib/core/response-metrics.ts";
import {MODEL_BENCHMARK_CASES,benchmarkCase,scoreBenchmark} from "../lib/core/model-benchmark.ts";
import {settleKnownCost} from "../lib/core/credit-settlement.ts";

const scope={attachments:false,comparison:false,live:false};
test("6.6 direct planner path stays narrow and respects deep and web modes",()=>{
 for(const q of ["Merhaba!","Nasılsın?","Teşekkür ederim."])assert.equal(automaticIntelligence(q,{},scope).plannerAllowed,false);
 assert.equal(automaticIntelligence("Merhaba",{thinkingMode:"deep"},scope).plannerAllowed,true);
 assert.equal(automaticIntelligence("Merhaba",{webSearch:true},scope).plannerAllowed,true);
 assert.equal(automaticIntelligence("Bugünün güncel haberlerini karşılaştır.",{},scope).plannerAllowed,true);
});
test("6.6 Auto recognizes Turkish task inflections and excludes paid candidates",()=>{
 assert.equal(routingTask("Yazılım geliştirmeyi açıkla",0),"code");
 assert.equal(routingTask("Şu iki değeri karşılaştır",0),"reasoning");
 assert.equal(routingTask("Bu metni özetle",0,16000),"long");
 assert.equal(routingTask("Python",1),"vision");
 assert.equal(modelPriority("Algoritmaları açıkla",0)[0],FREE_MODELS.code);
 const model=(id,prompt=0)=>({id,context:128000,vision:false,prompt,completion:0,request:0,image:0,supported:[]});
 assert.equal(chooseModel([model("paid/haiku",0.000001),model(FREE_MODELS.chat)],"auto","","Merhaba",0,100)?.id,FREE_MODELS.chat);
});
test("6.6 throughput never invents missing or cached speed",()=>{
 const m={promptTokens:500,completionTokens:100,estimated:false,stageMs:{providerFirstContent:400,providerBody:1400}};
 assert.equal(streamedTokenRate(m),100);
 assert.equal(streamedTokenRate({...m,estimated:true}),undefined);
 assert.equal(streamedTokenRate({...m,cacheHit:true}),undefined);
 assert.equal(streamedTokenRate({...m,stageMs:{providerBody:500}}),undefined);
 assert.equal(streamedTokenRate({...m,stageMs:{providerFirstContent:400,providerBody:450}}),undefined);
});
test("6.6 benchmark contains 24 unique cases across six categories",()=>{
 assert.equal(MODEL_BENCHMARK_CASES.length,24);
 assert.equal(new Set(MODEL_BENCHMARK_CASES.map(x=>x.id)).size,24);
 const categories=Object.groupBy(MODEL_BENCHMARK_CASES,x=>x.category);
 assert.equal(Object.keys(categories).length,6);
 for(const rows of Object.values(categories))assert.equal(rows.length,4);
 for(const c of MODEL_BENCHMARK_CASES){assert.equal(benchmarkCase(c.id),c);assert.equal(scoreBenchmark(c,c.expected),true);assert.equal(scoreBenchmark(c,"Wrong extra text"),false);}
 assert.equal(benchmarkCase("arbitrary user prompt"),undefined);
 assert.equal(scoreBenchmark(benchmarkCase("code-2"),"2, 4, 6"),true);
});
test("6.6 paid stream remains opt-in and missing usage never settles as zero",async()=>{
 let invoked=0;
 assert.equal(await settleKnownCost(undefined,async()=>{invoked++;return{error:null}}),"unknown_cost");
 assert.equal(invoked,0);
 const source=chatPipelineSource();
 assert.match(source,/NEXUS_PAID_STREAMING_ENABLED === "true"/);
 const stream=source.slice(source.indexOf("let clientCancelled=false;"),source.indexOf('responseHeaders.set("Content-Type", "text/event-stream;'));
 assert.match(stream,/shouldStop:\(\)=>clientCancelled&&!paidChoice/);
 const parser=readFileSync(new URL("../lib/chat/provider-stream.ts",import.meta.url),"utf8");
 assert.match(parser,/if\(observer.shouldStop\(\)\)break/);
 assert.match(stream,/paidChoice\?await settle\(reportedCost\(providerUsage\)\)/);
 assert.ok(stream.indexOf("await settle(reportedCost(providerUsage))")<stream.indexOf('type: "usage"'));
});
test("6.6 benchmark endpoint uses owner session, fixed Auto and existing chat path",()=>{
 const source=readFileSync(new URL("../app/api/admin/model-benchmark/route.ts",import.meta.url),"utf8");
 assert.match(source,/isCoreOwnerId\(user.id\)/);
 assert.match(source,/invalid_origin/);
 assert.match(source,/v.model!=="auto"/);
 assert.match(source,/benchmarkCase\(v.caseId\)/);
 assert.match(source,/skipResponseCache:true/);
 assert.match(source,/POST as chat/);
});
