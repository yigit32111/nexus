import test from "node:test";
import assert from "node:assert/strict";
import {retryCompletion} from "../lib/core/provider-timeout.ts";
test("failed retry reservation keeps original response readable",async()=>{
 const original=new Response("original",{status:503});
 const result=await retryCompletion(original,new AbortController().signal,async()=>null);
 assert.equal(result,original);assert.equal(await result.text(),"original");
});
test("successful retry replaces old response; 429 never retries",async()=>{
 const signal=new AbortController().signal;
 const original=new Response("old",{status:503});
 const replacement=new Response("new");
 assert.equal(await retryCompletion(original,signal,async()=>replacement),replacement);
 assert.equal(original.bodyUsed,true);
 const limited=new Response("limited",{status:429});
 assert.equal(await retryCompletion(limited,signal,async()=>{throw Error("must not retry")}),limited);
});
