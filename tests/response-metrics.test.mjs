import test from "node:test";
import assert from "node:assert/strict";
import {responseMetrics,sanitizeMetrics,unexpectedFreeCost,STAGE_KEYS,STAGE_LABELS,stageTimingRows} from "../lib/core/response-metrics.ts";
test("provider metrics preserve actual and cached token counts and costs",()=>{
 const value=responseMetrics({prompt_tokens:4678,completion_tokens:3017,prompt_tokens_details:{cached_tokens:100},completion_tokens_details:{reasoning_tokens:1500}},1,1,{costMicrousd:15600,latencyMs:27000,firstTokenMs:250,webSourceCount:6});
 assert.deepEqual(value,{promptTokens:4678,completionTokens:3017,estimated:false,costMicrousd:15600,cachedTokens:100,reasoningTokens:1500,latencyMs:27000,firstTokenMs:250,webSourceCount:6});
});
test("unreported usage remains an estimate and cost remains unknown",()=>{
 const value=responseMetrics(undefined,42,21,{latencyMs:1000,webSourceCount:0});
 assert.equal(value.estimated,true);
 assert.equal(value.promptTokens,42);
 assert.equal(value.costMicrousd,undefined);
});
test("invalid imported metrics cannot masquerade as provider counts",()=>{
 assert.equal(sanitizeMetrics({promptTokens:-1,completionTokens:1}),undefined);
 const value=sanitizeMetrics({promptTokens:10,completionTokens:20,costMicrousd:-5,cachedTokens:40,reasoningTokens:30});
 assert.equal(value.cachedTokens,undefined);assert.equal(value.reasoningTokens,undefined);assert.equal(value.costMicrousd,undefined);assert.equal(value.estimated,true);
});

test("unexpected cost is flagged only for a supposedly free route",()=>{
 assert.equal(unexpectedFreeCost(false,40000),true);
 assert.equal(unexpectedFreeCost(true,40000),false);
 assert.equal(unexpectedFreeCost(false,0),false);
 assert.equal(unexpectedFreeCost(false,undefined),false);
 const metrics=responseMetrics({prompt_tokens:1912,completion_tokens:111},0,0,{costMicrousd:40000,latencyMs:13450,webSourceCount:6,searchMode:"manual",costAnomaly:true});
 assert.equal(metrics.costMicrousd,40000);assert.equal(metrics.costAnomaly,true);assert.equal(metrics.searchMode,"manual");
});

test("5.4 phase metrics preserve allowed bounded values and drop unknown keys",()=>{
 const m=responseMetrics(undefined,12,4,{latencyMs:2000,webSourceCount:2,stageMs:{research:300,catalog:20,providerFirstContent:800,providerBody:1000,health:-1,context:1.5,routing:700000,secret:123}});
 assert.deepEqual(m.stageMs,{catalog:20,research:300,providerFirstContent:800,providerBody:1000});
 assert.equal(sanitizeMetrics({promptTokens:1,completionTokens:1,stageMs:[]}).stageMs,undefined);
 assert.equal(sanitizeMetrics({promptTokens:1,completionTokens:1,plannerFailure:"routing_cooldown"}).plannerFailure,"routing_cooldown");
});

test("every allowed timing stage has a visible Turkish label including zero-duration stages",()=>{
 const timings=Object.fromEntries(STAGE_KEYS.map((key,i)=>[key,i*25]));
 const rows=stageTimingRows({...timings,unknown:42});
 assert.equal(rows.length,STAGE_KEYS.length);
 assert.deepEqual(rows.map(r=>r.key),STAGE_KEYS);
 assert.ok(rows.every(r=>typeof r.label==="string"&&r.label.trim().length>0));
 assert.equal(rows[0].label,STAGE_LABELS.auth);
 assert.equal(rows[0].ms,0);
 assert.deepEqual(stageTimingRows({auth:246,requestBody:4,ownerAccess:719,attachments:0,secret:123}).map(r=>r.ms),[246,4,719,0]);
 assert.deepEqual(stageTimingRows({auth:-1,billingAccess:600001}),[]);
});
test("billing and planner phases survive metric transport",()=>{
 const stageMs={plannerQuota:300,plannerLog:400,billingAccess:500,completionReserve:600,billingSettlement:700,healthWrite:100,usageLog:200};
 assert.deepEqual(responseMetrics(undefined,1,1,{latencyMs:8270,webSourceCount:0,stageMs}).stageMs,stageMs);
});

test("output diagnostics survive both provider and local message metric serialization",()=>{
 const outputDiagnostics={allocatedTokens:6128,limitReason:"budget",reservedMicrousd:400000,deadlineMs:240000,finishReason:"length"};
 const m=responseMetrics({prompt_tokens:1000,completion_tokens:6128},1,1,{latencyMs:90000,webSourceCount:0,outputDiagnostics});
 assert.deepEqual(m.outputDiagnostics,outputDiagnostics);
 assert.deepEqual(sanitizeMetrics(JSON.parse(JSON.stringify(m))).outputDiagnostics,outputDiagnostics);
 assert.equal(sanitizeMetrics({...m,outputDiagnostics:{...outputDiagnostics,allocatedTokens:0}}).outputDiagnostics,undefined);
 assert.equal(sanitizeMetrics({...m,outputDiagnostics:{...outputDiagnostics,limitReason:"unlimited"}}).outputDiagnostics,undefined);
 assert.equal(sanitizeMetrics({...m,outputDiagnostics:{...outputDiagnostics,finishReason:"untrusted provider text"}}).outputDiagnostics.finishReason,"unknown");
});

test("rate-limit latency is included in bounded stage diagnostics",()=>{
 assert.deepEqual(stageTimingRows({auth:50,rateGate:125,requestBody:2}).map(r=>[r.key,r.ms]),[["auth",50],["rateGate",125],["requestBody",2]]);
 assert.equal(STAGE_LABELS.rateGate,"İstek hız sınırı kontrolü");
});
