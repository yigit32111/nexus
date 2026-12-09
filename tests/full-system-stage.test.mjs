import test from "node:test";
import assert from "node:assert/strict";
import {stageConfig,stageAccount,providerCases,providerResult,stageStreamPayload} from "../scripts/full-system-stage-lib.mjs";
const a="00000000-0000-4000-8000-000000000001",b="00000000-0000-4000-8000-000000000002";
const env={NEXUS_TEST_ISOLATED_ONLY:"yes",NEXUS_TEST_ACCOUNT_A:a,NEXUS_TEST_ACCOUNT_B:b,NEXUS_TEST_BUILD_COMMIT:"a".repeat(40)};
test("stage requires distinct disposable IDs and explicit isolation",()=>{
 assert.equal(stageConfig({}),null);
 assert.equal(stageConfig({...env,NEXUS_TEST_ACCOUNT_B:a}),null);
 assert.equal(stageConfig({...env,NEXUS_TEST_BUILD_COMMIT:"main"}),null);
 assert.equal(stageConfig(env).freeProvider,false);
 assert.equal(stageConfig({...env,NEXUS_TEST_FREE_PROVIDER:"yes"}).freeProvider,true);
});
test("stage rejects admin, premium and enabled payments before real requests",()=>{
 const body={accountId:a,isAdmin:false,plan:"free",premiumEnabled:false,paymentsEnabled:false};
 assert.equal(stageAccount({status:200,body},a),true);
 for(const change of [{accountId:b},{isAdmin:true},{plan:"pro"},{premiumEnabled:true},{paymentsEnabled:true},{}]){
  if(Object.keys(change).length)assert.equal(stageAccount({status:200,body:{...body,...change}},a),false);
 }
 assert.equal(stageAccount({status:401,body},a),false);
});
test("real response measurement fails closed on unknown cost, cache or incomplete output",()=>{
 const body={model:"fixture/model:free",reply:"391",completionStatus:"complete",usage:{estimated:false,costMicrousd:0,promptTokens:10,completionTokens:2}};
 const check=b=>providerResult(providerCases[0],{status:200,body:b});
 assert.equal(check(body).passed,true);
 for(const usage of [{costMicrousd:undefined},{estimated:true},{cacheHit:true},{costAnomaly:true},{costMicrousd:1}])assert.equal(check({...body,usage:{...body.usage,...usage}}).passed,false);
 assert.equal(check({...body,completionStatus:"partial"}).passed,false);
 assert.equal(check({...body,model:"fixture/paid"}).passed,false);
 assert.equal(check({...body,reply:"390"}).passed,false);
 assert.equal(providerResult(providerCases[1],{status:200,body}).passed,false);
 assert.equal(providerResult(providerCases[1],{status:200,body:{...body,webSources:[{title:"Example Domain",url:"https://example.com/",excerpt:"Example Domain test"}]}}).passed,true);
});

test("provider-only acceptance needs explicit free-provider opt-in",()=>{
 assert.equal(stageConfig({...env,NEXUS_TEST_STAGE_MODE:"provider"}),null);
 assert.equal(stageConfig({...env,NEXUS_TEST_STAGE_MODE:"invalid"}),null);
 assert.equal(stageConfig({...env,NEXUS_TEST_STAGE_MODE:"provider",NEXUS_TEST_FREE_PROVIDER:"yes"}).providerOnly,true);
 assert.equal(providerCases.length,6);
});
test("real SSE measurement requires model identity, final usage and DONE",()=>{
 const model="fixture/model:free",usage={model,estimated:false,costMicrousd:0,promptTokens:10,completionTokens:2,firstTokenMs:123};
 const events=[{type:"response_model",model},{type:"content",text:"18"},{type:"content",text:"0"},{type:"completion_status",status:"complete"},{type:"usage",usage}];
 const wire=items=>items.map(x=>"data: "+JSON.stringify(x)+"\n\n").join("")+"data: [DONE]\n\n";
 const c=providerCases.find(c=>c.id==="stream");
 const payload=stageStreamPayload(wire(events));
 assert.equal(providerResult(c,{status:200,transport:"sse",body:payload}).passed,true);
 assert.equal(providerResult(c,{status:200,body:payload}).passed,false);
 assert.equal(stageStreamPayload(wire(events).replace("data: [DONE]","")),null);
 assert.equal(stageStreamPayload(wire(events.slice(0,-1))),null);
 assert.equal(stageStreamPayload(wire([...events,{type:"usage",usage}])),null);
 assert.equal(stageStreamPayload(wire([...events.slice(0,-1),{type:"usage",usage:{...usage,model:"different/model:free"}}])),null);
 assert.equal(stageStreamPayload(wire(events)+"data: {}\n\n"),null);
 assert.equal(stageStreamPayload("x".repeat(256001)),null);
});
test("fixed Turkish and code output checks do not execute model-generated code",()=>{
 const body={model:"fixture/model:free",reply:"Günaydın.",completionStatus:"complete",usage:{estimated:false,costMicrousd:0,promptTokens:10,completionTokens:2}};
 assert.equal(providerResult(providerCases.find(c=>c.id==="turkish"),{status:200,body}).passed,true);
 assert.equal(providerResult(providerCases.find(c=>c.id==="code"),{status:200,body:{...body,reply:"20"}}).passed,true);
 assert.equal(providerResult(providerCases.find(c=>c.id==="code"),{status:200,body:{...body,reply:"21"}}).passed,false);
});

test("failed provider evidence exposes bounded reasons without raw response content",()=>{
 const result=providerResult(providerCases.find(c=>c.id==="research"),{status:200,body:{reply:"secret arbitrary message",completionStatus:"complete",webSources:[]}});
 assert.equal(result.passed,false);
 assert.ok(result.failures.includes("free_model_not_verified"));
 assert.ok(result.failures.includes("zero_cost_not_verified"));
 assert.equal(result.sourceCount,0);
 assert.doesNotMatch(JSON.stringify(result),/secret arbitrary message/);
 const rate=providerResult(providerCases[0],{status:429,body:null});
 assert.equal(rate.httpStatus,429);
 assert.ok(rate.failures.includes("http_status"));
 assert.equal(providerCases.at(-1).id,"research");
 assert.equal(providerCases.length,6);
});

test("provider failure reports safe selected model, completion status and known zero usage without leaking reply",()=>{
 const body={model:"fixture/zero-price",reply:"",completionStatus:"interrupted",completionNotice:"private arbitrary upstream detail",usage:{estimated:false,costMicrousd:0,promptTokens:500,completionTokens:0,latencyMs:7000}};
 const result=providerResult(providerCases[0],{status:200,body});
 assert.equal(result.passed,false);
 assert.equal(result.selectedModel,"fixture/zero-price");
 assert.equal(result.completionStatus,"interrupted");
 assert.equal(result.reportedCostMicrousd,0);
 assert.equal(result.completionTokens,0);
 assert.doesNotMatch(JSON.stringify(result),/private arbitrary upstream detail/);
 const bad=providerResult(providerCases[0],{status:200,body:{...body,model:"some raw private value",usage:{costMicrousd:-1}}});
 assert.equal(bad.selectedModel,undefined);
 assert.equal(bad.reportedCostMicrousd,undefined);
});
