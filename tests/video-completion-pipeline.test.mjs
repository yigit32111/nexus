import test from "node:test";
import assert from "node:assert/strict";
import {completeVideoPipeline} from "../lib/providers/video-completion-pipeline.ts";
import {VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const owner="10000000-0000-4000-8000-000000000001",requestId="20000000-0000-4000-8000-000000000002",assetId="30000000-0000-4000-8000-000000000003";
const bytes=new Uint8Array([0,0,0,12,102,116,121,112,105,115,111,109]);
function fixture(){
 const calls=[];let claimed=false;const row={owner,requestId,providerId:"fixture-job",state:"active",reservedMicrousd:500};
 const ops={load:async()=>row,record:async()=>{calls.push("record");return true;},cost:async()=>{calls.push("cost");return {providerId:"fixture-job",finalVerified:true,actualMicrousd:200};},settle:async()=>{calls.push("settle");return true;},claimArchive:async()=>{calls.push("claim");if(claimed)return null;claimed=true;return assetId;},persist:async()=>{calls.push("persist");return "stored";}};
 const transport={submit:async()=>{throw Error("must not submit");},poll:async()=>{calls.push("poll");return {status:200,body:{id:"fixture-job",status:"completed"}};},content:async()=>{calls.push("content");return new Response(bytes,{headers:{"Content-Type":"video/mp4"}});}};
 const moderator={prompt:async()=>null,media:async()=>{calls.push("screen");return {policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"allow"};}};
 return {row,ops,transport,moderator,calls,run:()=>completeVideoPipeline(owner,requestId,ops,transport,moderator,new AbortController().signal)};
}
test("terminal state, verified settlement, screening and archive claim are ordered",async()=>{
 const f=fixture();assert.deepEqual(await f.run(),{status:"saved",assetId});
 assert.deepEqual(f.calls,["poll","record","cost","settle","content","screen","claim","persist"]);
});
test("wrong owner and mismatched provider identity never access media or settle",async()=>{
 const f=fixture();f.row.owner=requestId;assert.equal((await f.run()).status,"missing");assert.deepEqual(f.calls,[]);
 f.row.owner=owner;f.ops.cost=async()=>({providerId:"other",finalVerified:true,actualMicrousd:1});assert.equal((await f.run()).status,"cost_pending");assert.ok(!f.calls.includes("settle"));
});
test("unknown or excessive cost does not release hold or download",async()=>{
 const f=fixture();f.ops.cost=async()=>null;assert.equal((await f.run()).status,"cost_pending");
 f.ops.cost=async()=>({providerId:"fixture-job",finalVerified:true,actualMicrousd:501});assert.equal((await f.run()).status,"cost_review");
 assert.ok(!f.calls.includes("settle"));assert.ok(!f.calls.includes("content"));
});
test("blocked or incomplete media is never saved",async()=>{
 const f=fixture();f.moderator.media=async()=>({policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"block"});
 assert.equal((await f.run()).status,"blocked");f.moderator.media=async()=>null;assert.equal((await f.run()).status,"unavailable");
 assert.ok(!f.calls.includes("claim"));assert.ok(!f.calls.includes("persist"));
});
test("concurrent completion attempts claim one archive only",async()=>{
 const f=fixture();const results=await Promise.all([f.run(),f.run()]);
 assert.equal(results.filter(x=>x.status==="saved").length,1);assert.equal(f.calls.filter(x=>x==="persist").length,1);
});
test("terminal failure settles verified cost but never downloads and pending archive is not retried",async()=>{
 const f=fixture();f.row.state="failed";assert.equal((await f.run()).status,"failed");assert.deepEqual(f.calls,["cost","settle"]);
 f.row.state="completed";f.row.archive={id:assetId,stored:false};assert.equal((await f.run()).status,"archive_unresolved");
 f.row.archive.stored=true;assert.deepEqual(await f.run(),{status:"saved",assetId});
 assert.deepEqual(f.calls,["cost","settle"]);
});

test("later classifier mutation during archive claim does not alter saved approved bytes",async()=>{
 const f=fixture();let input;
 f.moderator.media=async(value)=>{input=value;return {policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"allow"};};
 f.ops.claimArchive=async()=>{input[0]=1;return assetId;};
 f.ops.persist=async(owner,id,body)=>{assert.deepEqual(body,bytes);assert.notEqual(body,input);return "stored";};
 assert.deepEqual(await f.run(),{status:"saved",assetId});
});

test("abort after recording a terminal state prevents cost lookup and settlement",async()=>{
 const f=fixture(),c=new AbortController();
 f.ops.record=async()=>{f.calls.push("record");c.abort();return true;};
 assert.deepEqual(await completeVideoPipeline(owner,requestId,f.ops,f.transport,f.moderator,c.signal),{status:"unavailable"});
 assert.deepEqual(f.calls,["poll","record"]);
});
test("abort while cost evidence is being read never settles or archives",async()=>{
 const f=fixture(),c=new AbortController();
 f.ops.cost=async()=>{f.calls.push("cost");c.abort();return {providerId:"fixture-job",finalVerified:true,actualMicrousd:200};};
 assert.deepEqual(await completeVideoPipeline(owner,requestId,f.ops,f.transport,f.moderator,c.signal),{status:"unavailable"});
 assert.deepEqual(f.calls,["poll","record","cost"]);
});
test("abort after settlement prevents content download",async()=>{
 const f=fixture(),c=new AbortController();
 f.ops.settle=async()=>{f.calls.push("settle");c.abort();return true;};
 assert.deepEqual(await completeVideoPipeline(owner,requestId,f.ops,f.transport,f.moderator,c.signal),{status:"unavailable"});
 assert.deepEqual(f.calls,["poll","record","cost","settle"]);
});
test("abort during persistence does not advertise unconfirmed delivery",async()=>{
 const f=fixture(),c=new AbortController();
 f.ops.persist=async()=>{f.calls.push("persist");c.abort();return "stored";};
 assert.deepEqual(await completeVideoPipeline(owner,requestId,f.ops,f.transport,f.moderator,c.signal),{status:"archive_unresolved"});
 assert.equal(f.calls.filter(x=>x==="persist").length,1);
});
