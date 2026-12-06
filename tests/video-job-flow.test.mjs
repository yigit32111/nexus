import test from "node:test";
import assert from "node:assert/strict";
import {createVideoJob,refreshVideoJob,readCompletedVideo} from "../lib/providers/video-job-flow.ts";
const models=[{id:"fixture/video",name:"Fixture",durations:[4],ratios:["16:9"],resolutions:["720p"],audio:false,pricingSkus:{}}];
const request={model:"fixture/video",prompt:"A forest at sunrise",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
const signal=()=>new AbortController().signal;
const mp4=new Uint8Array([0,0,0,12,102,116,121,112,105,115,111,109]);
function fixture(){
 const calls=[];let polls=0;
 return {calls,transport:{
 submit:async body=>{calls.push(["submit",body]);return {status:202,body:{id:"fixture-job",status:"pending",polling_url:"https://untrusted.invalid"}};},
 poll:async id=>{calls.push(["poll",id]);return {status:200,body:{id,status:++polls===1?"in_progress":"completed"}};},
 content:async id=>{calls.push(["content",id]);return new Response(mp4,{headers:{"Content-Type":"video/mp4","Content-Length":"12"}});}
 }};
}
test("provider-shaped lifecycle creates once, polls the same job, downloads only after completion",async()=>{
 const {calls,transport}=fixture();const s=signal();
 let job=await createVideoJob({...request,callback_url:"https://untrusted.invalid"},models,transport,s);
 assert.deepEqual(job,{id:"fixture-job",status:"pending"});
 await assert.rejects(readCompletedVideo(job,transport,s),/VIDEO_NOT_READY/);
 job=await refreshVideoJob(job,transport,s);assert.equal(job.status,"in_progress");
 job=await refreshVideoJob(job,transport,s);assert.equal(job.status,"completed");
 assert.deepEqual(await refreshVideoJob(job,transport,s),job);
 assert.deepEqual(await readCompletedVideo(job,transport,s),{bytes:mp4,mime:"video/mp4"});
 assert.deepEqual(calls,[["submit",request],["poll","fixture-job"],["poll","fixture-job"],["content","fixture-job"]]);
});
test("invalid requests and aborts never dispatch, failed submission is not retried",async()=>{
 const {calls,transport}=fixture();const c=new AbortController();c.abort();
 await assert.rejects(createVideoJob(request,models,transport,c.signal),/VIDEO_CANCELLED/);
 await assert.rejects(createVideoJob({...request,duration:99},models,transport,signal()),/VIDEO_INVALID_REQUEST/);
 assert.equal(calls.length,0);
 let submitted=0;const broken={...transport,submit:async()=>{submitted++;throw Error("unknown result");}};
 await assert.rejects(createVideoJob(request,models,broken,signal()),/unknown result/);assert.equal(submitted,1);
});
test("poll rejects mismatched IDs and stops at terminal states",async()=>{
 const {transport,calls}=fixture();const job={id:"fixture-job",status:"pending"};
 await assert.rejects(refreshVideoJob(job,{...transport,poll:async()=>({status:200,body:{id:"different-job",status:"completed"}})},signal()),/VIDEO_INVALID_JOB/);
 for(const status of ["failed","cancelled","expired"])assert.deepEqual(await refreshVideoJob({...job,status},transport,signal()),{...job,status});
 assert.equal(calls.length,0);
});
test("content rejects invalid media and oversized streams",async()=>{
 const {transport}=fixture();const job={id:"fixture-job",status:"completed"};
 for(const response of [()=>new Response("<html>",{headers:{"Content-Type":"text/html"}}),()=>new Response(new Uint8Array(16),{headers:{"Content-Type":"video/mp4"}}),()=>new Response(mp4,{headers:{"Content-Type":"video/mp4","Content-Length":"999999999"}})])await assert.rejects(readCompletedVideo(job,{...transport,content:async()=>response()},signal()),/VIDEO_CONTENT/);
 await assert.rejects(readCompletedVideo(job,{...transport,content:async()=>new Response(new Uint8Array(13),{headers:{"Content-Type":"video/mp4"}})},signal(),12),/VIDEO_SIZE/);
});

test("completed video rejects partial responses and range headers",async()=>{
 const {transport}=fixture();const job={id:"fixture-job",status:"completed"};
 for(const options of [{status:206,headers:{"Content-Type":"video/mp4"}},{status:200,headers:{"Content-Type":"video/mp4","Content-Range":"bytes 0-11/24"}}]){
  await assert.rejects(readCompletedVideo(job,{...transport,content:async()=>new Response(mp4,options)},signal()),/VIDEO_CONTENT/);
 }
});
test("abort settles a blocked media read and cancels the source",async()=>{
 const {transport}=fixture();const job={id:"fixture-job",status:"completed"};const c=new AbortController();
 let started,cancelled=false;
 const reading=new Promise(resolve=>{started=resolve;});
 const stream=new ReadableStream({pull(){started();return new Promise(()=>{});},cancel(){cancelled=true;}},{highWaterMark:0});
 const result=readCompletedVideo(job,{...transport,content:async()=>new Response(stream,{headers:{"Content-Type":"video/mp4"}})},c.signal);
 await reading;c.abort();
 await assert.rejects(result,/VIDEO_CANCELLED/);assert.equal(cancelled,true);
});
test("abort during content acquisition cancels the returned body",async()=>{
 const {transport}=fixture();const job={id:"fixture-job",status:"completed"};const c=new AbortController();let cancelled=false;
 const response=new Response(new ReadableStream({cancel(){cancelled=true;}},{highWaterMark:0}),{headers:{"Content-Type":"video/mp4"}});
 await assert.rejects(readCompletedVideo(job,{...transport,content:async()=>{c.abort();return response;}},c.signal),/VIDEO_CANCELLED/);
 assert.equal(cancelled,true);
});
