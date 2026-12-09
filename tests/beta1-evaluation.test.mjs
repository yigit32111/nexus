import test from "node:test";
import assert from "node:assert/strict";
import {benchmarkCase,MODEL_BENCHMARK_CASES,scoreBenchmark} from "../lib/core/model-benchmark.ts";
import {measureAutoChatResponse} from "../lib/core/auto-chat-benchmark.ts";
import {chooseModel,estimateReservation} from "../lib/core/model-policy.ts";
import {routingTask} from "../lib/core/plans.ts";
import {assessEvidence,compressEvidence,followupQuery,mergeEvidence} from "../lib/core/research-intelligence.ts";
import {reportBenchmarkObservations} from "../scripts/beta1-benchmark-report.mjs";

const row=(sampleId,extra={})=>({sampleId,caseId:"chat-1",mode:"auto_chat",model:"fixture/fast:free",measured:true,passed:true,
 firstTokenMs:100,totalMs:400,costMicrousd:0,...extra});

test("fixed suite: Turkish, code, context and instruction scores are objective",()=>{
 assert.equal(new Set(MODEL_BENCHMARK_CASES.map(c=>c.id)).size,MODEL_BENCHMARK_CASES.length);
 const fixtures=[
  ["chat-2"," SALI ","perşembe"],["chat-4","Teşekkür  ederim","teşekkür"],
  ["code-1","12","2,4,6"],["code-2"," 2, 4, 6 ","2,4,6,8"],
  ["context-1","OR-728","OR-729"],["instruction-4","9, 5, 2","2,5,9"]
 ];
 for(const [id,correct,incorrect] of fixtures){const c=benchmarkCase(id);assert.ok(c);assert.equal(scoreBenchmark(c,correct),true,id);assert.equal(scoreBenchmark(c,incorrect),false,id);}
 assert.equal(scoreBenchmark(benchmarkCase("code-1"),"12 because the sum is 12"),false);
});

test("auto-chat scoring requires a complete response with actual provider usage",async()=>{
 const testCase=benchmarkCase("code-1");
 const usage={model:"fixture/coder:free",estimated:false,promptTokens:12,completionTokens:2,costMicrousd:0};
 const announce={type:"response_model",model:usage.model};
 const content={type:"content",text:"12"};
 const completion={type:"completion_status",status:"complete"};
 const used={type:"usage",usage};
 const sse=(...frames)=>new Response(frames.map(f=>`data: ${typeof f==="string"?f:JSON.stringify(f)}\n\n`).join(""),{headers:{"Content-Type":"text/event-stream"}});
 const correct=await measureAutoChatResponse(sse(announce,content,completion,used,"[DONE]"),testCase);
 assert.equal(correct.measured,true);
 assert.equal(correct.passed,true);
 const wrong=await measureAutoChatResponse(sse(announce,{...content,text:"13"},completion,used,"[DONE]"),testCase);
 assert.equal(wrong.measured,true);
 assert.equal(wrong.passed,false);
 for(const response of [
  sse(announce,content,used,"[DONE]"),
  sse(announce,content,{...completion,status:"filtered"},used,"[DONE]"),
  sse(announce,content,completion,used),
  sse(announce,content,used,"[DONE]",completion),
  sse(announce,{...content,text:"12"+" ".repeat(4094)+"extra"},completion,used,"[DONE]"),
  Response.json({reply:"12",model:usage.model,usage,completionStatus:"interrupted"}),
  Response.json({reply:"12",model:usage.model,usage:{...usage,cacheHit:true},completionStatus:"complete"}),
 ]){
  const result=await measureAutoChatResponse(response,testCase);
  assert.equal(result.measured,false);
  assert.equal(result.passed,false);
  assert.equal(result.metrics.costMicrousd,0);
 }
});

test("offline report keeps execution surfaces, failed attempts and missing cost separate",()=>{
 const report=reportBenchmarkObservations([
  row("a"),row("b",{passed:false,totalMs:800,costMicrousd:null}),
  row("c",{measured:false,passed:false,totalMs:null,firstTokenMs:null,costMicrousd:70}),
  row("d",{caseId:"code-2",totalMs:1000,costMicrousd:10}),
  row("e",{mode:"isolated_provider_stream",totalMs:1200,costMicrousd:100}),
  row("unresolved",{model:null,measured:false,passed:false,firstTokenMs:null,totalMs:null,costMicrousd:null})
 ]);
 assert.equal(report.provenance,"operator_supplied_not_verified");
 assert.equal(report.attempts,6);assert.equal(report.groups.length,3);
 assert.equal(report.modes.auto_chat.attempted,5);assert.equal(report.modes.auto_chat.unresolvedModel,1);assert.equal(report.modes.auto_chat.unmeasured,2);
 const g=report.groups.find(g=>g.mode==="auto_chat"&&g.model!==null);
 assert.equal(g.summary.attempted,4);assert.equal(g.summary.measured,3);assert.equal(g.summary.unmeasured,1);
 assert.equal(g.summary.accuracyMeasured,2/3);assert.equal(g.accuracyPerMeasuredCase,.75);
 assert.equal(g.summary.totalMs.p50,800);assert.equal(g.summary.totalMs.p95,1000);
 assert.equal(g.summary.costMicrousd.knownSubtotal,80);assert.equal(g.summary.costMicrousd.unknownSamples,1);
 assert.equal(g.categories.code.measured,1);assert.equal(g.categories.math.accuracyMeasured,null);
 assert.equal(g.comparisonInputsComplete,false);
 assert.equal(report.groups.find(g=>g.model===null).summary.costMicrousd.knownSubtotal,null);
});

test("report requires repeated measured coverage, actual timings and cost even when score is high",()=>{
 const rows=MODEL_BENCHMARK_CASES.flatMap(c=>[1,2].map(n=>row(`${c.id}-${n}`,{caseId:c.id,passed:c.id!=="code-1"})));
 let group=reportBenchmarkObservations(rows).groups[0];
 assert.equal(group.comparisonInputsComplete,true);assert.equal(group.fullCoverage,true);
 assert.ok(Math.abs(group.accuracyPerMeasuredCase-(1-1/MODEL_BENCHMARK_CASES.length))<1e-9);
 assert.ok(Math.abs(group.categories.code.accuracyMeasured-(1-1/MODEL_BENCHMARK_CASES.filter(c=>c.category==="code").length))<1e-9);
 group=reportBenchmarkObservations(rows.slice(1)).groups[0];
 assert.equal(group.fullCoverage,false);assert.equal(group.comparisonInputsComplete,false);
 group=reportBenchmarkObservations([{...rows[0],costMicrousd:null},...rows.slice(1)]).groups[0];
 assert.equal(group.fullCoverage,true);assert.equal(group.comparisonInputsComplete,false);
 group=reportBenchmarkObservations([{...rows[0],firstTokenMs:null},...rows.slice(1)]).groups[0];
 assert.equal(group.fullCoverage,true);assert.equal(group.comparisonInputsComplete,false);
});

test("report rejects duplicate samples, forged categories and impossible measurements",()=>{
 for(const bad of [{caseId:"arbitrary"},{mode:"unknown"},{category:"math"},{model:null},{measured:false},{costMicrousd:-1},{firstTokenMs:500},{passed:"true"},{sampleId:"user data"},{model:"fixture/fast?secret"}]){
  assert.throws(()=>reportBenchmarkObservations([row("a",bad)]),/Invalid observation/);
 }
 assert.throws(()=>reportBenchmarkObservations([row("a"),row("a")]),/Invalid observation/);
 assert.deepEqual(reportBenchmarkObservations([]).groups,[]);
});

const m=(id,description,extra={})=>({id,description,context:64000,vision:false,prompt:0,completion:0,request:0,image:0,supported:[],...extra});
test("representative Turkish routing baseline keeps zero-price, vision and context invariants",()=>{
 const fast=m("fixture/fast:free","small fast"),coder=m("fixture/coder:free","coding"),think=m("fixture/reasoner:free","reasoning"),vision=m("fixture/vision:free","",{vision:true}),paid=m("fixture/paid","coding reasoning small fast",{vision:true,prompt:.001});
 const models=[fast,coder,think,vision,paid];
 for(const f of [
  {query:"Merhaba! Bugün nasılsın?",images:0,tokens:50,task:"chat",expected:fast.id},
  {query:"JavaScript kodundaki hatayı düzelt.",images:0,tokens:150,task:"code",expected:coder.id},
  {query:"Bu denklemi adım adım çöz, sonucu hesapla.",images:0,tokens:150,task:"reasoning",expected:think.id},
  {query:"Python kodunun ekran görüntüsü",images:1,tokens:150,task:"vision",expected:vision.id},
 ]){
  assert.equal(routingTask(f.query,f.images,f.tokens),f.task);
  const model=chooseModel(models,"auto","",f.query,f.images,f.tokens);
  assert.equal(model.id,f.expected);assert.equal(estimateReservation(model,f.tokens,f.images,false),0);
 }
 assert.equal(routingTask("Şunu özetle",0,15000),"long");
 assert.equal(chooseModel(models,"auto","","Şunu özetle",0,64000),undefined);
 assert.equal(chooseModel(models,"missing/model","","Python kodu",0,100),undefined);
});

test("synthetic research evidence preserves citation provenance and reports insufficient coverage",()=>{
 const excerpt="Kurgusal teknik belgede JavaScript dizilerinin değişmez yöntemleri ve kod örnekleri yer alır. ".repeat(8);
 const first={title:"JavaScript dizileri",url:"https://example.com/one#section",excerpt};
 const second={...first,url:"https://example.org/two",excerpt:"JavaScript dizilerinin kod örnekleri, dizi kopyalama ve filtreleme yöntemlerini gösterir. ".repeat(8)};
 const third={...first,url:"https://example.com/three",excerpt:"JavaScript dizilerinin kod örnekleri, özgün verileri koruyarak dönüştürme işlemlerini anlatır. ".repeat(8)};
 const duplicate={...first,url:"https://example.com/one#another"};
 const unsafe={...first,url:"http://127.0.0.1/secret"};
 const rss={...first,url:"https://example.org/rss",coverage:"Yayıncının RSS haber özeti"};
 const query="JavaScript dizilerinin kod örnekleri";
 const rows=mergeEvidence([first,unsafe],[duplicate,second,third]);
 assert.equal(rows.length,3);assert.equal(assessEvidence(query,rows).adequate,true);
 assert.equal(assessEvidence(query,[first,duplicate,second]).adequate,false);
 assert.equal(assessEvidence(query,[first,second,unsafe]).adequate,false);
 assert.equal(assessEvidence(query,mergeEvidence([first,third],[rss])).adequate,false);
 assert.ok(followupQuery(query,mergeEvidence([first],[rss])));
 assert.equal(followupQuery(query,rows),null);
 const compressed=compressEvidence(rows,query,600);
 assert.deepEqual(compressed.map(r=>r.url),rows.map(r=>r.url));
 assert.ok(compressed.reduce((sum,r)=>sum+r.excerpt.length,0)<=600);
 assert.ok(compressed.every(r=>r.excerpt.includes("JavaScript")));
 const tiny=compressEvidence(rows,query,5);
 assert.deepEqual(tiny.map(r=>r.url),rows.map(r=>r.url));
 assert.equal(tiny.reduce((sum,r)=>sum+r.excerpt.length,0),5);
});
