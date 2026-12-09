import test from "node:test";
import assert from "node:assert/strict";
import {checkOwnerFreeCorrelation} from "../lib/chat/correlation-canary-check.ts";
const owner="owner-fixture";
const usage={id:"operation-fixture",user_id:owner,model:"example/model:free",provider:"OPENROUTER",feature:"chat",cost_microusd:0};
const link={operation_id:usage.id,provider_generation_id:"gen-fixture"};
const signal=new AbortController().signal;
test("owner free generation is verified without disclosing IDs or costs",async()=>{
 const report=await checkOwnerFreeCorrelation(owner,usage,link,async(id,model)=>{assert.equal(id,link.provider_generation_id);assert.equal(model,usage.model);return {verified:true,costMicrousd:0};},signal);
 assert.deepEqual(report,{mode:"owner_free_metadata",status:"verified"});
});
test("ineligible rows and mismatched links never trigger provider lookup",async()=>{
 const reject=async()=>{assert.fail("unexpected provider call");};
 for(const patch of [{user_id:"other"},{cost_microusd:1},{cost_microusd:null},{model:"example/paid"},{provider:"OTHER"},{feature:"planner"}])assert.equal((await checkOwnerFreeCorrelation(owner,{...usage,...patch},link,reject,signal)).status,"no_candidate");
 assert.equal((await checkOwnerFreeCorrelation(owner,usage,{...link,operation_id:"other"},reject,signal)).status,"unlinked");
 assert.equal((await checkOwnerFreeCorrelation(owner,usage,{...link,provider_generation_id:"https://example.com"},reject,signal)).status,"unlinked");
});
test("nonzero authoritative cost, unavailable provider and abort cannot pass verification",async()=>{
 assert.equal((await checkOwnerFreeCorrelation(owner,usage,link,async()=>({verified:true,costMicrousd:1}),signal)).status,"cost_mismatch");
 assert.equal((await checkOwnerFreeCorrelation(owner,usage,link,async()=>({verified:false,reason:"unavailable"}),signal)).status,"unverified");
 const ctl=new AbortController();ctl.abort();
 assert.equal((await checkOwnerFreeCorrelation(owner,usage,link,async()=>{assert.fail("unexpected lookup");},ctl.signal)).status,"unverified");
});
