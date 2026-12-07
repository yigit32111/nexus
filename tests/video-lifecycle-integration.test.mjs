import test from "node:test";
import assert from "node:assert/strict";
import {submitVideoPipeline} from "../lib/providers/video-submit-pipeline.ts";
import {runVideoPollBatch} from "../lib/providers/video-poll-batch.ts";
import {createVideoPollCompletion} from "../lib/providers/video-poll-completion.ts";
import {VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const owner="10000000-0000-4000-8000-000000000001",requestId="20000000-0000-4000-8000-000000000002",asset="30000000-0000-4000-8000-000000000003",lease="40000000-0000-4000-8000-000000000004";
const models=[{id:"fixture/video",name:"Fixture",durations:[4],ratios:["16:9"],resolutions:["720p"],audio:false,pricingSkus:{}}];
const input={model:"fixture/video",prompt:"A paper boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
const bytes=Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]);
const verdict=(coverage,decision="allow")=>({policy:VIDEO_SAFETY_POLICY,coverage,complete:true,decision});
function fixture(){
 let row=null,held=0,actual=null,leased=false,stopped=false,ready=true,claimed=false,saved=null,completed=false,submissions=0;
 const calls=[],signal=new AbortController().signal;
 const scope=(o,id)=>assert.deepEqual([o,id],[owner,requestId]);
 const record=async(o,id,providerId,state)=>{scope(o,id);if(!row)return false;row={...row,providerId,state};calls.push("record:"+state);return true;};
 const moderator={prompt:async()=>{calls.push("prompt");return verdict("prompt");},media:async()=>{calls.push("screen");return verdict("video_and_audio");}};
 const transport={submit:async(req)=>{assert.deepEqual(req,input);assert.equal(held,500);submissions++;calls.push("submit");return {status:202,body:{id:"fixture-job",status:"pending"}};},poll:async(id)=>{assert.equal(id,"fixture-job");calls.push("poll");return {status:200,body:{id,status:completed?"completed":"pending"}};},content:async(id)=>{assert.equal(id,"fixture-job");assert.equal(actual,200);calls.push("content");return new Response(bytes,{headers:{"content-type":"video/mp4"}});}};
 const options={enabled:true,owner,requestId,input,models,maxAuthorizedMicrousd:500,signal,now:()=>10000,moderator,transport,ops:{
  quote:async(o,request)=>{assert.equal(o,owner);calls.push("quote");return {quote:{request,upperBoundMicrousd:500,issuedAt:9000,expiresAt:11000},limits:{wallet:1000,daily:1000,global:1000,perRequest:1000}};},
  reserve:async(o,id,hash,model,amount)=>{scope(o,id);assert.match(hash,/^[0-9a-f]{64}$/);assert.equal(model,input.model);if(row)return false;held=amount;row={owner:o,requestId:id,state:"submitting",providerId:null,reservedMicrousd:amount};calls.push("reserve");return true;},
  record,unknown:async()=>{row.state="unknown";calls.push("unknown");}
 }};
 const completion={
  load:async(o,id)=>{scope(o,id);calls.push("load");return row?{...row}:null;},record,
  cost:async(id)=>{assert.equal(id,"fixture-job");calls.push("cost");return {providerId:id,finalVerified:true,actualMicrousd:200};},
  settle:async(o,id,provider,cost)=>{scope(o,id);assert.equal(provider,"fixture-job");assert.equal(row.state,"completed");assert.ok(cost<=held);actual=cost;calls.push("settle");return true;},
  claimArchive:async(o,id)=>{scope(o,id);assert.equal(actual,200);if(claimed)return null;claimed=true;calls.push("archive");return asset;},
  persist:async(o,id,data)=>{assert.equal(o,owner);assert.equal(id,asset);assert.ok(claimed);assert.deepEqual(data,bytes);saved=Uint8Array.from(data);calls.push("persist");return "stored";}
 };
 const batch={
  list:async()=>row&&["active","completed"].includes(row.state)&&!leased&&!stopped&&ready?[{user_id:owner,request_id:requestId}]:[],
  claim:async(o,id)=>{scope(o,id);if(leased||stopped||!ready)return null;leased=true;calls.push("lease");return lease;},
  run:createVideoPollCompletion(completion,transport,moderator),
  finish:async(o,id,t,outcome)=>{scope(o,id);assert.equal(t,lease);assert.ok(leased);leased=false;ready=false;stopped=!["pending","cost_pending"].includes(outcome);calls.push("finish:"+outcome);return true;}
 };
 return {options,completion,moderator,transport,batch,calls,submit:()=>submitVideoPipeline(options),tick:()=>runVideoPollBatch(true,batch,signal),complete:()=>{completed=true;ready=true;},inspect:()=>({held,actual,saved,submissions,stopped})};
}
test("synthetic lifecycle: one submission, pending tick, settled screened archive and no replay",async()=>{
 const f=fixture();
 assert.equal((await f.submit()).status,"accepted");
 assert.equal((await f.submit()).status,"not_authorized");
 assert.deepEqual(await f.tick(),{status:"complete",selected:1,processed:1,outcomes:{pending:1}});
 assert.equal((await f.tick()).selected,0);
 f.complete();
 assert.deepEqual(await f.tick(),{status:"complete",selected:1,processed:1,outcomes:{saved:1}});
 assert.deepEqual(f.inspect(),{held:500,actual:200,saved:bytes,submissions:1,stopped:true});
 assert.equal((await f.tick()).selected,0);
 assert.equal(f.calls.filter(x=>x==="persist").length,1);
 assert.ok(f.calls.indexOf("settle")<f.calls.indexOf("screen"));
 assert.ok(f.calls.indexOf("screen")<f.calls.indexOf("persist"));
});
test("synthetic lifecycle: missing final cost retains reservation and blocks media download",async()=>{
 const f=fixture();await f.submit();f.complete();f.completion.cost=async()=>null;
 assert.deepEqual((await f.tick()).outcomes,{cost_pending:1});
 assert.deepEqual(f.inspect(),{held:500,actual:null,saved:null,submissions:1,stopped:false});
 assert.ok(!f.calls.includes("content"));
});
test("synthetic lifecycle: blocked media never reaches archive or delivery",async()=>{
 const f=fixture();await f.submit();f.complete();f.moderator.media=async()=>verdict("video_and_audio","block");
 assert.deepEqual((await f.tick()).outcomes,{blocked:1});
 assert.equal(f.inspect().saved,null);
 assert.equal(f.inspect().stopped,true);
 assert.ok(!f.calls.includes("archive"));
 assert.equal((await f.tick()).selected,0);
});
test("synthetic lifecycle: ambiguous provider dispatch keeps hold and cannot enter queue or submit again",async()=>{
 const f=fixture();f.options.transport.submit=async()=>{throw Error("unknown fixture response");};
 assert.equal((await f.submit()).status,"unresolved");
 assert.equal((await f.submit()).status,"not_authorized");
 assert.equal((await f.tick()).selected,0);
 assert.equal(f.inspect().held,500);
 assert.equal(f.inspect().actual,null);
});
