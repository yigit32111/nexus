import test from "node:test";
import assert from "node:assert/strict";
import {handleDeveloperRpc,developerTools} from "../lib/core/developer-mcp.ts";
import {diagnosticFixtureReport} from "../lib/core/diagnostic-fixtures.ts";
import {runLiveVectorBenchmark} from "../lib/core/live-vector-benchmark.ts";
import {publishBenchmark,readBenchmark,clearBenchmark,publicationEpoch} from "../lib/core/developer-report.ts";
import {EMBEDDING_MODEL} from "../lib/core/embedding-compat.ts";
const rpc=(method,params)=>handleDeveloperRpc({jsonrpc:"2.0",id:1,method,params});
test("MCP negotiates a supported protocol and lists only fixed read-only tools",()=>{
 assert.equal(rpc("initialize",{protocolVersion:"2025-06-18"}).body.result.protocolVersion,"2025-06-18");
 const tools=rpc("tools/list",{}).body.result.tools;
 assert.deepEqual(tools.map(t=>t.name),developerTools.map(t=>t.name));
 assert.ok(tools.every(t=>t.annotations.readOnlyHint&&t.inputSchema.additionalProperties===false));
 assert.equal(handleDeveloperRpc({jsonrpc:"2.0",method:"notifications/initialized"}).status,202);
 assert.equal(rpc("tools/call",{name:"execute_shell",arguments:{}}).body.error.code,-32602);
 assert.equal(rpc("tools/call",{name:"run_diagnostics",arguments:{command:"anything"}}).body.error.code,-32602);
 assert.equal(rpc("resources/read",{uri:"secret"}).body.error.code,-32601);
});
test("fixture reports are truthful and contain no claim of live inference or DB access",()=>{
 const report=diagnosticFixtureReport();
 assert.equal(report.passed,report.total);
 assert.equal(report.liveProviderTested,false);
 assert.equal(report.liveDatabaseTested,false);
 const result=JSON.parse(rpc("tools/call",{name:"run_diagnostics",arguments:{}}).body.result.content[0].text);
 assert.deepEqual(result,report);
});
const vec=i=>Array.from({length:1024},(_,j)=>j===i?1:0);
function mockProvider(cost=0){
 const calls=[];
 const fetcher=async(url,init)=>{
  calls.push({url,init});
  if(url.endsWith("/models"))return Response.json({data:[{id:EMBEDDING_MODEL,pricing:{prompt:"0",completion:"0"}}]});
  const body=JSON.parse(init.body);
  const ids=body.input_type==="search_query"?[0,0,1,3,4,5]:[0,1,2,3];
  return Response.json({model:EMBEDDING_MODEL,usage:{cost},data:ids.map((id,index)=>({index,embedding:vec(id)}))});
 };
 return {fetcher,calls};
}
test("live benchmark uses fixed bounded batches, verifies zero cost and reserves each call",async()=>{
 const mock=mockProvider();
 let reserves=0;
 const result=await runLiveVectorBenchmark({key:"fixture-key",signal:new AbortController().signal,reserve:async()=>{reserves++;return true},fetcher:mock.fetcher});
 assert.equal(result.ok,true);assert.equal(result.report.passed,6);assert.equal(result.report.total,6);
 assert.equal(result.report.databaseTested,false);
 assert.equal(reserves,2);assert.equal(mock.calls.length,3);
 for(const call of mock.calls.slice(1)){
  const b=JSON.parse(call.init.body);
  assert.equal(b.model,EMBEDDING_MODEL);assert.equal(b.dimensions,1024);
  assert.equal(b.provider.allow_fallbacks,false);assert.ok(Object.values(b.provider.max_price).every(n=>n===0));
 }
 assert.ok(!JSON.stringify(result).includes("fixture-key"));
 clearBenchmark();assert.equal(readBenchmark(),null);
 const epoch=publicationEpoch();
 assert.equal(publishBenchmark(result.report,epoch,1000),true);
 assert.equal(readBenchmark(1001).report.passed,6);
 assert.equal(readBenchmark(601000),null);
 clearBenchmark();assert.equal(publishBenchmark(result.report,epoch,1000),false);
 assert.equal(readBenchmark(),null);
});
test("live benchmark fails closed on quota or nonzero cost",async()=>{
 const denied=mockProvider();
 const a=await runLiveVectorBenchmark({key:"fixture",signal:new AbortController().signal,reserve:async()=>false,fetcher:denied.fetcher});
 assert.deepEqual(a,{ok:false,reason:"quota",phase:"query",attempts:0});assert.equal(denied.calls.length,1);
 const paid=mockProvider(0.1);
 const b=await runLiveVectorBenchmark({key:"fixture",signal:new AbortController().signal,reserve:async()=>true,fetcher:paid.fetcher});
 assert.deepEqual(b,{ok:false,reason:"embedding_cost",phase:"query",attempts:1});assert.equal(paid.calls.length,2);
});

test("explicit batch format rejection recovers with bounded separately reserved singleton calls",async()=>{
 const mock=mockProvider();let reserves=0,calls=0;
 const fetcher=async(url,init)=>{
  if(url.endsWith("/models"))return mock.fetcher(url,init);
  calls++;
  const b=JSON.parse(init.body);
  if(b.input.length>1)return new Response("rejected",{status:400});
  const text=b.input[0];
  const i=b.input_type==="search_query"?(text.includes("LUMEN")||text.includes("Bilimsel")?0:text.includes("Fotovoltaik")?1:text.includes("Ödünç")?3:text.includes("Jüpiter")?4:5):(text.includes("LUMEN")?0:text.includes("Güneş")?1:text.includes("Ankara")?2:3);
  return Response.json({model:EMBEDDING_MODEL,usage:{cost:0},data:[{index:0,embedding:vec(i)}]});
 };
 const result=await runLiveVectorBenchmark({key:"fixture",signal:new AbortController().signal,reserve:async()=>{reserves++;return true},fetcher});
 assert.equal(result.ok,true);assert.equal(result.report.passed,6);assert.equal(result.report.singletonFallback,true);assert.equal(result.report.embeddingCalls,12);assert.equal(calls,12);assert.equal(reserves,12);
});
test("provider status and stage are retained; auth, rate limit and server failures never retry",async()=>{
 for(const status of [401,402,403,404,429,500,502,503]){
  const mock=mockProvider();let calls=0;
  const result=await runLiveVectorBenchmark({key:"fixture",signal:new AbortController().signal,reserve:async()=>true,fetcher:async(url,init)=>{if(url.endsWith("/models"))return mock.fetcher(url,init);calls++;return new Response("secret error details",{status});}});
  assert.deepEqual(result,{ok:false,reason:"provider_http",phase:"query",attempts:1,httpStatus:status});
  assert.equal(calls,1);assert.ok(!JSON.stringify(result).includes("secret error details"));
 }
});
