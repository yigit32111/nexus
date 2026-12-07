import test from "node:test";
import assert from "node:assert/strict";
import {runVideoPollTick} from "../lib/providers/video-poll-worker.ts";
const owner="10000000-0000-4000-8000-000000000001",id="20000000-0000-4000-8000-000000000002",token="30000000-0000-4000-8000-000000000003";
const signal=()=>new AbortController().signal;
test("only claimed ticks run and finish with their own token",async()=>{
 let claimed=false,runs=0;const ops={claim:async()=>{if(claimed)return null;claimed=true;return token;},run:async()=>{runs++;return {status:"pending"};},finish:async(o,i,t,s)=>{assert.deepEqual([o,i,t,s],[owner,id,token,"pending"]);return true;}};
 const results=await Promise.all(Array.from({length:8},()=>runVideoPollTick(owner,id,ops,signal())));
 assert.equal(runs,1);assert.equal(results.filter(r=>r.status==="pending").length,1);
});
test("unknown result stops instead of retrying",async()=>{
 const ops={claim:async()=>token,run:async()=>{throw Error("unknown");},finish:async(o,i,t,s)=>{assert.equal(s,"unavailable");return true;}};
 assert.equal((await runVideoPollTick(owner,id,ops,signal())).status,"unavailable");
});
test("unconfirmed lease or settlement never reports success",async()=>{
 const ops={claim:async()=>token,run:async()=>({status:"saved"}),finish:async()=>false};
 assert.equal((await runVideoPollTick(owner,id,ops,signal())).status,"unresolved");
 assert.equal((await runVideoPollTick(owner,id,{...ops,claim:async()=>{throw Error("unknown");}},signal())).status,"unresolved");
});
test("invalid owner and cancelled work cannot claim",async()=>{
 const ops={claim:async()=>{throw Error("unexpected");},run:async()=>{throw Error("unexpected");},finish:async()=>false};
 assert.equal((await runVideoPollTick("bad",id,ops,signal())).status,"skipped");
 const c=new AbortController();c.abort();assert.equal((await runVideoPollTick(owner,id,ops,c.signal)).status,"skipped");
});
