import test from "node:test";
import assert from "node:assert/strict";
import {runVideoPollBatch,parseVideoPollCandidates} from "../lib/providers/video-poll-batch.ts";
const u="10000000-0000-4000-8000-000000000001",a="20000000-0000-4000-8000-000000000002",b="20000000-0000-4000-8000-000000000003",token="30000000-0000-4000-8000-000000000003";
const rows=[{user_id:u,request_id:a},{user_id:u,request_id:b}];
const signal=()=>new AbortController().signal;
test("candidate batch validates exact scopes, size and duplicate keys",()=>{
 assert.deepEqual(parseVideoPollCandidates(rows,2),rows);
 for(const bad of [[rows[0],rows[0]],[{user_id:"bad",request_id:a}],[null],{rows}])assert.equal(parseVideoPollCandidates(bad,2),null);
 assert.equal(parseVideoPollCandidates(rows,1),null);
});
test("disabled batch makes no calls",async()=>{
 const forbidden=async()=>{throw Error("not called");};
 assert.equal((await runVideoPollBatch(false,{list:forbidden,claim:forbidden,run:forbidden,finish:forbidden},signal())).status,"disabled");
});
test("valid candidates execute sequentially with exact lease scopes and aggregate only",async()=>{
 const calls=[];const ops={list:async()=>rows,claim:async(o,i)=>{calls.push("claim:"+i);return token;},run:async(o,i)=>{assert.equal(o,u);calls.push("run:"+i);return {status:"pending"};},finish:async(o,i,t)=>{assert.equal(t,token);calls.push("finish:"+i);return true;}};
 assert.deepEqual(await runVideoPollBatch(true,ops,signal()),{status:"complete",selected:2,processed:2,outcomes:{pending:2}});
 assert.deepEqual(calls,["claim:"+a,"run:"+a,"finish:"+a,"claim:"+b,"run:"+b,"finish:"+b]);
});
test("ambiguous lease stops the batch, never retries or runs next candidate",async()=>{
 let claims=0;
 const ops={list:async()=>rows,claim:async()=>{claims++;throw Error("ambiguous");},run:async()=>{throw Error("not called");},finish:async()=>false};
 assert.deepEqual(await runVideoPollBatch(true,ops,signal()),{status:"interrupted",selected:2,processed:1,outcomes:{unresolved:1}});
 assert.equal(claims,1);
});
test("cancellation aborts a noncooperative discovery without claiming",async()=>{
 const c=new AbortController();let claims=0;
 const ops={list:async()=>new Promise(()=>{c.abort();}),claim:async()=>{claims++;return token;},run:async()=>({status:"pending"}),finish:async()=>true};
 assert.equal((await runVideoPollBatch(true,ops,c.signal)).status,"unavailable");
 assert.equal(claims,0);
});

test("unavailable or unresolved archive work interrupts the batch without starting another job",async()=>{
 for(const status of ["unavailable","archive_unresolved"]){
  let claims=0;
  const ops={list:async()=>rows,claim:async()=>{claims++;return token;},run:async()=>({status}),finish:async(o,i,t,outcome)=>{assert.equal(outcome,status);return true;}};
  assert.deepEqual(await runVideoPollBatch(true,ops,signal()),{status:"interrupted",selected:2,processed:1,outcomes:{[status]:1}});
  assert.equal(claims,1);
 }
});
