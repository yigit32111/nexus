import test from "node:test";
import assert from "node:assert/strict";
import {stageConfig,stageAccount,providerCases,providerResult} from "../scripts/full-system-stage-lib.mjs";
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
