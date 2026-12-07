import test from "node:test";
import assert from "node:assert/strict";
import {createVideoPollCompletion} from "../lib/providers/video-poll-completion.ts";
import {VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const owner="10000000-0000-4000-8000-000000000001",id="20000000-0000-4000-8000-000000000002",asset="30000000-0000-4000-8000-000000000003";
const signal=()=>new AbortController().signal;
const bytes=Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]);
function fixture(){
 const calls=[];
 const ops={load:async(o,r)=>{calls.push("load");return {owner:o,requestId:r,providerId:"fixture-job",state:"active",reservedMicrousd:500};},record:async()=>true,cost:async()=>({providerId:"fixture-job",finalVerified:true,actualMicrousd:250}),settle:async()=>true,claimArchive:async()=>asset,persist:async(o,a,b)=>{assert.equal(o,owner);assert.equal(a,asset);assert.deepEqual(b,bytes);calls.push("persist");return "stored";}};
 const readTransport={poll:async()=>{calls.push("poll");return {status:200,body:{id:"fixture-job",status:"completed"}};},content:async()=>{calls.push("content");return new Response(bytes,{headers:{"content-type":"video/mp4"}});},submit:async()=>{throw Error("must never submit");}};
 const moderator={prompt:async()=>null,media:async()=>({policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"allow"})};
 return {ops,readTransport,moderator,calls};
}
test("completion worker returns only status after owned and screened persistence",async()=>{
 const f=fixture(),run=createVideoPollCompletion(f.ops,f.readTransport,f.moderator);
 assert.deepEqual(await run(owner,id,signal()),{status:"saved"});
 assert.deepEqual(f.calls,["load","poll","content","persist"]);
});
test("missing full moderator or cancelled request cannot start work",async()=>{
 const f=fixture();
 assert.deepEqual(await createVideoPollCompletion(f.ops,f.readTransport,null)(owner,id,signal()),{status:"unavailable"});
 const c=new AbortController();c.abort();
 assert.deepEqual(await createVideoPollCompletion(f.ops,f.readTransport,f.moderator)(owner,id,c.signal),{status:"unavailable"});
 assert.deepEqual(f.calls,[]);
});
test("unknown cost cannot download or persist media",async()=>{
 const f=fixture();f.ops.cost=async()=>null;
 assert.deepEqual(await createVideoPollCompletion(f.ops,f.readTransport,f.moderator)(owner,id,signal()),{status:"cost_pending"});
 assert.deepEqual(f.calls,["load","poll"]);
});
test("blocked media never reaches storage or returns an asset identity",async()=>{
 const f=fixture();f.moderator.media=async()=>({policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"block"});
 assert.deepEqual(await createVideoPollCompletion(f.ops,f.readTransport,f.moderator)(owner,id,signal()),{status:"blocked"});
 assert.deepEqual(f.calls,["load","poll","content"]);
});
