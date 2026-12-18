import test from "node:test";
import assert from "node:assert/strict";
import {readTurnStatus,RecoveryUnavailable} from "../lib/chat/recovery.ts";
import {createChatTimings} from "../lib/chat/timings.ts";
import {benchmarkSummary} from "../lib/core/benchmark-summary.ts";

test("outage stops after four reads and three backoffs",async()=>{
 const waits=[];
 let reads=0;
 await assert.rejects(readTurnStatus(new AbortController().signal,
   async()=>{reads++;throw Error();},async(_,ms)=>waits.push(ms),()=>{}),RecoveryUnavailable);
 assert.equal(reads,4);
 assert.deepEqual(waits,[800,1600,3200]);
});
test("account switch cancels reconnect without another read",async()=>{
 const c=new AbortController();
 let reads=0;
 await assert.rejects(readTurnStatus(c.signal,async()=>{reads++;throw Error();},
   async()=>c.abort(),()=>{}),{name:"AbortError"});
 assert.equal(reads,1);
});
test("recovery returns first successful read",async()=>{
 let reads=0;
 const job=await readTurnStatus(new AbortController().signal,async()=>{
   if(++reads===1)throw Error();
   return "completed";
 },async()=>{},()=>{});
 assert.equal(job,"completed");
 assert.equal(reads,2);
});
test("timings identify innermost failing stage only within request",async()=>{
 let t=0;
 const a=createChatTimings(()=>t),b=createChatTimings();
 const error=Error("sensitive");
 await assert.rejects(a.timed("context",()=>a.timed("memoryRead",()=>{t+=7;throw error;})));
 assert.equal(a.stageMs.memoryRead,7);
 assert.equal(a.failureStage(error),"memoryRead");
 assert.equal(b.failureStage(error),"unknown");
});
test("summary separates missing data, zero cost and per model results",()=>{
 const sample={model:"test/one",caseId:"math-1",measured:true,passed:true,firstTokenMs:120,totalMs:300,costMicrousd:null};
 const s=benchmarkSummary([sample,{...sample,passed:false,firstTokenMs:100,costMicrousd:0},
   {...sample,measured:false,firstTokenMs:9000},{...sample,model:"test/two",firstTokenMs:null}]);
 assert.deepEqual(s.first,{count:2,p50:100,p95:120});
 assert.deepEqual(s.groups.map(g=>[g.passed,g.count]),[[1,2],[1,1]]);
 assert.equal(s.missing,1);
 assert.equal(s.costCount,1);
 assert.equal(s.knownCost,0);
 assert.equal(benchmarkSummary([sample]).knownCost,null);
});
