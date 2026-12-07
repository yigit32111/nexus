import test from "node:test";
import assert from "node:assert/strict";
import {createVideoCreditLedgerAdapter} from "../lib/providers/video-credit-ledger-adapter.ts";
const owner="11111111-1111-4111-8111-111111111111",id="22222222-2222-4222-8222-222222222222",hash="a".repeat(64);
test("ledger forwards exactly the validated scoped reservation",async()=>{
 const calls=[],ops=createVideoCreditLedgerAdapter(async(n,a)=>{calls.push([n,a]);return true;});
 assert.equal(await ops.reserve(owner,id,hash,"fixture/video",500),true);
 assert.deepEqual(calls,[["nexus_video_credit_reserve",{p_user:owner,p_request:id,p_hash:hash,p_model:"fixture/video",p_amount:500}]]);
});
test("invalid identifiers, amounts and job state cannot reach the ledger",async()=>{
 const ops=createVideoCreditLedgerAdapter(async()=>assert.fail("unexpected RPC"));
 for(const args of [["bad",id,hash,"fixture/video",1],[owner,id,"bad","fixture/video",1],[owner,id,hash,"bad",1],[owner,id,hash,"fixture/video",0],[owner,id,hash,"fixture/video",5000001],[owner,id,hash,"fixture/video",0.1]])assert.equal(await ops.reserve(...args),false);
 assert.equal(await ops.record(owner,id,"bad/url","active"),false);
 assert.equal(await ops.record(owner,id,"fixture","submitting"),false);
 assert.equal(await ops.unknown(owner,"bad"),false);
});
test("only an explicit boolean is a known response; malformed replies preserve ambiguity",async()=>{
 for(const value of [null,undefined,"true",0,{},[]]){
  const ops=createVideoCreditLedgerAdapter(async()=>value);
  await assert.rejects(ops.reserve(owner,id,hash,"fixture/video",500),/VIDEO_LEDGER_UNAVAILABLE/);
  await assert.rejects(ops.record(owner,id,"fixture","active"),/VIDEO_LEDGER_UNAVAILABLE/);
 }
 const ops=createVideoCreditLedgerAdapter(async()=>false);
 assert.equal(await ops.reserve(owner,id,hash,"fixture/video",500),false);
});
test("known provider identity and unknown transition are distinct calls, with no retry",async()=>{
 const calls=[],ops=createVideoCreditLedgerAdapter(async(n,a)=>{calls.push([n,a]);return true;});
 assert.equal(await ops.record(owner,id,"fixture-job","active"),true);
 assert.equal(await ops.unknown(owner,id),true);
 assert.deepEqual(calls,[["nexus_video_job_record",{p_user:owner,p_request:id,p_provider:"fixture-job",p_state:"active"}],["nexus_video_job_unknown",{p_user:owner,p_request:id}]]);
});
