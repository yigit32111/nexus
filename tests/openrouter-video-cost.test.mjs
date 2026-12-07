import test from "node:test";
import assert from "node:assert/strict";
import {exactVideoMicrousd,videoCostEvidence,createOpenRouterVideoCostReader} from "../lib/providers/openrouter-video-cost.ts";
const job={id:"job-fixture",status:"completed",generation_id:"gen-fixture",usage:{cost:0.5,is_byok:false}};
const generation={data:{id:"gen-fixture",total_cost:0.5,is_byok:false}};
const signal=()=>new AbortController().signal;
test("exact conversion does not silently round, coerce or infer zero",()=>{
 for(const value of [null,undefined,"0.5",-1,NaN,Infinity,0.0000001])assert.equal(exactVideoMicrousd(value),null);
 assert.equal(exactVideoMicrousd(0),0);assert.equal(exactVideoMicrousd(0.123456),123456);
});
test("cost verification requires matching terminal job, generation and cost",()=>{
 assert.deepEqual(videoCostEvidence(job.id,job,generation),{providerId:job.id,finalVerified:true,actualMicrousd:500000});
 for(const bad of [{...job,status:"failed"},{...job,id:"other"},{...job,usage:{}},{...job,usage:{cost:0.5,is_byok:true}}])assert.equal(videoCostEvidence(job.id,bad,generation),null);
 for(const data of [{...generation.data,id:"other"},{...generation.data,total_cost:0.4},{...generation.data,is_byok:true},{...generation.data,is_byok:undefined}])assert.equal(videoCostEvidence(job.id,job,{data}),null);
});
test("cost reader makes only fixed-origin authenticated GET calls",async()=>{
 const calls=[];const read=createOpenRouterVideoCostReader("fixture-key",async(url,init)=>{calls.push([url,init]);return Response.json(calls.length===1?job:generation);});
 assert.equal((await read(job.id,signal())).actualMicrousd,500000);
 assert.deepEqual(calls.map(([url,init])=>[url,init.method]),[["https://openrouter.ai/api/v1/videos/job-fixture","GET"],["https://openrouter.ai/api/v1/generation?id=gen-fixture","GET"]]);
 for(const [,init] of calls){assert.equal(init.redirect,"error");assert.equal(init.headers.Authorization,"Bearer fixture-key");}
});
test("missing cost, malformed ID, unavailable generation and abort fail closed",async()=>{
 let calls=0;const read=createOpenRouterVideoCostReader("fixture-key",async()=>{calls++;return calls===1?Response.json(job):new Response(null,{status:404});});
 assert.equal(await read("../x",signal()),null);assert.equal(calls,0);
 assert.equal(await read(job.id,signal()),null);assert.equal(calls,2);
 const c=new AbortController();c.abort();assert.equal(await read(job.id,c.signal),null);assert.equal(calls,2);
});
