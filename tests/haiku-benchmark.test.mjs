import test from "node:test";
import assert from "node:assert/strict";
import {checkBenchmarkKey,benchmarkKeyRemaining,dedicatedBenchmarkKey,HAIKU_BENCHMARK_MODEL} from "../lib/core/benchmark-key-policy.ts";
import {runHaikuBenchmark} from "../lib/core/haiku-benchmark-runner.ts";
import {benchmarkCase} from "../lib/core/model-benchmark.ts";
const meta={limit:0.3,limit_remaining:0.25,limit_reset:null,include_byok_in_limit:true,is_management_key:false,is_provisioning_key:false,expires_at:null};
test("benchmark provider key must have a separate non-resetting and verified cap",()=>{
 assert.equal(benchmarkKeyRemaining({data:meta}),250000);
 for(const bad of [{limit:0.31},{limit:null},{limit_reset:"daily"},{limit_remaining:0.4},{include_byok_in_limit:false},{is_management_key:true},{is_provisioning_key:true},{expires_at:"2000-01-01T00:00:00Z"}])assert.equal(benchmarkKeyRemaining({data:{...meta,...bad}}),null);
 assert.equal(dedicatedBenchmarkKey({NEXUS_BENCHMARK_API_KEY:"fixture"}),null);
 assert.equal(dedicatedBenchmarkKey({NEXUS_PAID_BENCHMARK_ENABLED:"true",NEXUS_BENCHMARK_API_KEY:"fixture",OPENROUTER_API_KEY:"fixture"}),null);
 assert.equal(dedicatedBenchmarkKey({NEXUS_PAID_BENCHMARK_ENABLED:"true",NEXUS_BENCHMARK_API_KEY:"fixture",OPENROUTER_API_KEY:"other"}),"fixture");
});
const route={model:{id:HAIKU_BENCHMARK_MODEL},reserve:10000,maxCompletionTokens:256,maxPrice:{prompt:0.8,completion:4,request:0,image:0}};
const c=benchmarkCase("math-1");
function stream({model=HAIKU_BENCHMARK_MODEL,usage={prompt_tokens:40,completion_tokens:3,cost:0.0001},done=true,finish="stop",answer="391",status=200}={}){
 const frames=[{model,choices:[{delta:{content:answer}}]},{model,choices:[{delta:{},finish_reason:finish}]},{model,usage,choices:[]}];
 return new Response(frames.map(f=>"data: "+JSON.stringify(f)+"\n\n").join("")+(done?"data: [DONE]\n\n":""),{status,headers:{"Content-Type":"text/event-stream"}});
}
function fixture(response,allowed=true,settled=true){
 const events=[];let t=1000;
 return {events,deps:{now:()=>{t+=200;return t},reserve:async amount=>{events.push(["reserve",amount]);return allowed},settle:async cost=>{events.push(["settle",cost]);return settled},open:async body=>{events.push(["open",body]);return response;}}};
}
test("Haiku actual model and complete terminal usage settle exactly once after a reservation",async()=>{
 const {events,deps}=fixture(stream());
 const result=await runHaikuBenchmark(c,route,deps);
 assert.equal(result.measured,true);assert.equal(result.passed,true);assert.equal(result.costMicrousd,100);
 assert.deepEqual(events.map(x=>x[0]),["reserve","open","settle"]);
 assert.equal(events[1][1].model,HAIKU_BENCHMARK_MODEL);
 assert.equal(events[1][1].provider.allow_fallbacks,false);
 assert.equal(events[2][1],100);
 assert.ok(result.firstTokenMs>0);assert.ok(result.totalMs>=result.firstTokenMs);
});
test("budget denial and non-Haiku model never open the provider",async()=>{
 for(const [r,allowed] of [[route,false],[{...route,model:{id:"other/model"}},true],[{...route,reserve:300001},true],[{...route,maxCompletionTokens:257},true]]){
  const {events,deps}=fixture(stream(),allowed);
  assert.equal((await runHaikuBenchmark(c,r,deps)).measured,false);
  assert.equal(events.some(x=>x[0]==="open"),false);
 }
});
test("missing cost, incomplete SSE and unexpected model retain unresolved holds",async()=>{
 for(const res of [stream({usage:null}),stream({done:false}),stream({model:"other/model"})]){
  const {events,deps}=fixture(res);
  assert.equal((await runHaikuBenchmark(c,route,deps)).measured,false);
  assert.equal(events.some(x=>x[0]==="settle"),false);
 }
});
test("explicit rejection releases known zero while ambiguous errors stay pending",async()=>{
 for(const [status,expected] of [[429,true],[504,false]]){
  const {events,deps}=fixture(new Response(null,{status}));
  assert.equal((await runHaikuBenchmark(c,route,deps)).measured,false);
  assert.equal(events.some(x=>x[0]==="settle"),expected);
  if(expected)assert.equal(events.at(-1)[1],0);
 }
});
test("cost overruns and unverified settlement cannot count as a measured pass",async()=>{
 for(const [res,settled] of [[stream({usage:{prompt_tokens:40,completion_tokens:3,cost:0.011}}),true],[stream(),false]]){
  const {events,deps}=fixture(res,true,settled);
  assert.equal((await runHaikuBenchmark(c,route,deps)).measured,false);
  assert.equal(events.some(x=>x[0]==="settle"),true);
 }
});

test("benchmark preflight returns precise allowlisted reasons without returning key metadata",()=>{
 const checks=[
 [{limit:0.31},"limit_invalid"],
 [{limit_reset:"monthly"},"limit_reset"],
 [{limit_remaining:0.4},"remaining_invalid"],
 [{include_byok_in_limit:false},"byok_not_included"],
 [{is_management_key:true},"key_type"],
 [{expires_at:"2000-01-01T00:00:00Z"},"key_expired"],
 [{limit_remaining:0},"budget_empty"]
 ];
 for(const [change,reason] of checks)assert.deepEqual(checkBenchmarkKey({data:{...meta,...change,label:"private-fixture"}}),{ok:false,reason});
 assert.deepEqual(checkBenchmarkKey({data:{...meta,label:"private-fixture"}}),{ok:true,remainingMicrousd:250000});
 assert.deepEqual(checkBenchmarkKey({}),{ok:false,reason:"invalid_metadata"});
});
