import test from "node:test";
import assert from "node:assert/strict";
import {fetchUntilHeaders,retryCompletion} from "../lib/core/provider-timeout.ts";
test("header deadline returns even when transport ignores abort; late response is discarded",{timeout:1000},async()=>{
 let resolve,attempt,cancelled=false;
 const result=await fetchUntilHeaders(signal=>{attempt=signal;return new Promise(r=>{resolve=r;});},new AbortController().signal,10);
 assert.equal(result.status,504);
 assert.equal(attempt.aborted,true);
 resolve(new Response(new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}})));
 await new Promise(r=>setImmediate(r));
 assert.equal(cancelled,true);
});
test("pre-cancelled request never dispatches",async()=>{
 const c=new AbortController();c.abort();
 await assert.rejects(fetchUntilHeaders(async()=>assert.fail("dispatched"),c.signal,10),{name:"AbortError"});
});
test("caller cancellation wins even if transport never settles",{timeout:1000},async()=>{
 const c=new AbortController();
 const p=fetchUntilHeaders(()=>new Promise(()=>{}),c.signal,500);
 c.abort();
 await assert.rejects(p,{name:"AbortError"});
});
test("successful headers retain overall cancellation but clear header timeout",async()=>{
 const c=new AbortController();let attempt;
 const res=await fetchUntilHeaders(async signal=>{attempt=signal;return new Response("ok");},c.signal,20);
 await new Promise(r=>setTimeout(r,40));
 assert.equal(attempt.aborted,false);assert.equal(await res.text(),"ok");
 c.abort();assert.equal(attempt.aborted,true);
});
test("original failed stream cancellation cannot stall a free-model replacement",{timeout:1000},async()=>{
 let cancelled=false,calls=0;
 const failed=new Response(new ReadableStream({cancel(){cancelled=true;return new Promise(()=>{});}}),{status:503});
 const res=await retryCompletion(failed,new AbortController().signal,async()=>{calls++;return new Response("ok");});
 assert.equal(await res.text(),"ok");assert.equal(calls,1);assert.equal(cancelled,true);
});
test("caller abort after free replacement discards both bodies",async()=>{
 const c=new AbortController();let discarded=0;
 const stream=()=>new ReadableStream({cancel(){discarded++;}});
 const failed=new Response(stream(),{status:503});
 await assert.rejects(retryCompletion(failed,c.signal,async()=>{c.abort();return new Response(stream());}),{name:"AbortError"});
 assert.equal(discarded,2);
});
