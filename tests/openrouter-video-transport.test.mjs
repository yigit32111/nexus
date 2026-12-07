import test from "node:test";
import assert from "node:assert/strict";
import {createOpenRouterVideoTransport} from "../lib/providers/openrouter-video-transport.ts";
const signal=()=>new AbortController().signal;
const job={id:"fixture-1",status:"pending"};
const request={model:"fixture/video",prompt:"A paper boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
test("transport uses fixed OpenRouter endpoints and whitelisted request fields",async()=>{
 const calls=[];
 const transport=createOpenRouterVideoTransport("fixture-key",async(url,init)=>{
  calls.push([url,init]);
  return url.endsWith("index=0")?new Response(new Uint8Array(12),{headers:{"Content-Type":"video/mp4"}}):Response.json(job,{status:init.method==="POST"?202:200});
 });
 assert.deepEqual(await transport.submit({...request,callback_url:"https://invalid.example"},signal()),{status:202,body:job});
 assert.deepEqual(await transport.poll(job.id,signal()),{status:200,body:job});
 assert.equal((await transport.content(job.id,signal())).status,200);
 assert.deepEqual(calls.map(([url,init])=>[url,init.method]),[
  ["https://openrouter.ai/api/v1/videos","POST"],
  ["https://openrouter.ai/api/v1/videos/fixture-1","GET"],
  ["https://openrouter.ai/api/v1/videos/fixture-1/content?index=0","GET"]
 ]);
 assert.deepEqual(JSON.parse(calls[0][1].body),request);
 for(const [,init] of calls){assert.equal(init.redirect,"error");assert.equal(init.headers.Authorization,"Bearer fixture-key");}
});
test("invalid job IDs and pre-aborted signals never dispatch",async()=>{
 let calls=0;const t=createOpenRouterVideoTransport("fixture-key",async()=>{calls++;return Response.json(job);});
 for(const id of ["../test","https://invalid.example","x?foo=1","x/y",""])await assert.rejects(t.poll(id,signal()),/VIDEO_TRANSPORT/);
 const c=new AbortController();c.abort();await assert.rejects(t.submit(request,c.signal),/VIDEO_TRANSPORT/);
 assert.equal(calls,0);assert.throws(()=>createOpenRouterVideoTransport(""),/VIDEO_TRANSPORT/);
});
test("unknown submission outcomes do not retry or expose raw errors",async()=>{
 let calls=0;const t=createOpenRouterVideoTransport("fixture-key",async()=>{calls++;throw Error("secret fixture");});
 await assert.rejects(t.submit(request,signal()),{message:"VIDEO_TRANSPORT"});assert.equal(calls,1);
 const denied=createOpenRouterVideoTransport("fixture-key",async()=>Response.json({error:"private detail"},{status:402}));
 assert.deepEqual(await denied.submit(request,signal()),{status:402,body:null});
});
test("successful job JSON is bounded and validated as JSON",async()=>{
 for(const response of [()=>new Response("x",{status:202}),()=>new Response("x".repeat(65537),{status:202,headers:{"Content-Type":"application/json"}}),()=>new Response("{broken",{status:202,headers:{"Content-Type":"application/json"}})]){
  const t=createOpenRouterVideoTransport("fixture-key",async()=>response());
  await assert.rejects(t.submit(request,signal()),/VIDEO_TRANSPORT/);
 }
});
