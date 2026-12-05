import test from "node:test";
import assert from "node:assert/strict";
import {createPresencePulse,PRESENCE_INTERVAL_MS} from "../lib/core/presence-pulse.ts";
function fixture(overrides={}){
 let now=0,visible=true,reads=0,touches=0,refreshes=0;
 const p=createPresencePulse({now:()=>now,visible:()=>visible,hasSession:async()=>{reads++;return true;},touch:async()=>{touches++;return true;},onSuccess:()=>{refreshes++;},...overrides});
 return {...p,advance:ms=>{now+=ms;},hide:()=>{visible=false;},show:()=>{visible=true;},counts:()=>[reads,touches,refreshes]};
}
test("presence limits visibility bursts and concurrent calls to one attempt per interval",async()=>{
 const f=fixture();
 await Promise.all(Array.from({length:20},()=>f.pulse()));
 assert.deepEqual(f.counts(),[1,1,1]);
 f.advance(PRESENCE_INTERVAL_MS-1);await f.pulse();assert.deepEqual(f.counts(),[1,1,1]);
 f.advance(1);await f.pulse();assert.deepEqual(f.counts(),[2,2,2]);
});
test("hidden and stopped presence do not issue new calls",async()=>{
 const f=fixture();f.hide();await f.pulse();assert.deepEqual(f.counts(),[0,0,0]);
 f.show();await f.pulse();f.stop();f.advance(PRESENCE_INTERVAL_MS);await f.pulse();
 assert.deepEqual(f.counts(),[1,1,1]);
});
test("stopping while session check is pending prevents a touch",async()=>{
 let resolve;const f=fixture({hasSession:()=>new Promise(r=>{resolve=r;})});
 const pending=f.pulse();f.stop();resolve(true);await pending;assert.deepEqual(f.counts(),[0,0,0]);
});
test("presence failures and absent sessions never refresh and do not escape",async()=>{
 for(const overrides of [{hasSession:async()=>false},{hasSession:async()=>{throw Error("fixture");}},{touch:async()=>false},{touch:async()=>{throw Error("fixture");}}]){
  const f=fixture(overrides);await f.pulse();assert.equal(f.counts()[2],0);
 }
});
test("slow presence cannot overlap and a stopped request does not refresh",async()=>{
 let resolve,touches=0;const f=fixture({touch:()=>{touches++;return new Promise(r=>{resolve=r;});}});
 const first=f.pulse();await Promise.resolve();
 f.advance(PRESENCE_INTERVAL_MS*2);await f.pulse();assert.equal(touches,1);
 f.stop();resolve(true);await first;assert.equal(f.counts()[2],0);
});
