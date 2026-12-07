import test from "node:test";
import assert from "node:assert/strict";
import {createSightengineVideoScreen,parseSightengineVideoReview,combineSightengineVideoScreen} from "../lib/providers/sightengine-video-screen.ts";
import {screenApprovedVideo,VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const workflow="wfl_fixture",settings={enabled:true,apiUser:"fixture_user",apiSecret:"fixture_secret",workflow};
const bytes=Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]);
const reply={status:"success",request:{id:"req_fixture"},workflow:{id:workflow},summary:{action:"accept"},data:{frames:[{fixture:true}]}};
const signal=()=>new AbortController().signal;
const json=(value=reply)=>new Response(JSON.stringify(value),{headers:{"content-type":"application/json"}});
test("documented workflow decisions are partial or fail closed, never full approval",()=>{
 assert.equal(parseSightengineVideoReview(reply,workflow),"partial_pass");
 assert.equal(parseSightengineVideoReview({...reply,summary:{action:"reject"}},workflow),"block");
 assert.equal(parseSightengineVideoReview({...reply,summary:{action:"review"}},workflow),"review");
 for(const bad of [null,{...reply,status:"failure"},{...reply,workflow:{id:"wfl_other"}},{...reply,data:{frames:[]}},{...reply,summary:{action:"allow"}}])assert.equal(parseSightengineVideoReview(bad,workflow),"unavailable");
});
test("explicitly disabled, absent credentials, invalid bytes or aborted requests make no calls",async()=>{
 let calls=0;
 const send=async()=>{calls++;return json();};
 assert.equal(await createSightengineVideoScreen({...settings,enabled:false},send)(bytes,signal()),"unavailable");
 assert.equal(await createSightengineVideoScreen({...settings,apiSecret:""},send)(bytes,signal()),"unavailable");
 assert.equal(await createSightengineVideoScreen(settings,send)(new Uint8Array(3),signal()),"unavailable");
 const c=new AbortController();c.abort();
 assert.equal(await createSightengineVideoScreen(settings,send)(bytes,c.signal),"unavailable");
 assert.equal(calls,0);
});
test("mock transport sends bytes only to the fixed HTTPS endpoint with no public URL or redirects",async()=>{
 let calls=0;
 const screen=createSightengineVideoScreen(settings,async(url,init)=>{
  calls++;assert.equal(url,"https://api.sightengine.com/1.0/video/check-workflow-sync.json");
  assert.equal(init.method,"POST");assert.equal(init.redirect,"error");assert.equal(init.cache,"no-store");
  assert.equal(init.body.get("workflow"),workflow);assert.equal(init.body.get("api_user"),settings.apiUser);
  assert.equal(init.body.has("stream_url"),false);assert.equal(init.body.has("callback_url"),false);
  assert.deepEqual(new Uint8Array(await init.body.get("media").arrayBuffer()),bytes);
  return json();
 });
 assert.equal(await screen(bytes,signal()),"partial_pass");assert.equal(calls,1);
});
test("unavailable or oversized provider responses cannot approve",async()=>{
 for(const response of [new Response("error",{status:429}),new Response("{}",{headers:{"content-type":"application/json","content-length":"9999999"}}),new Response("{broken",{headers:{"content-type":"application/json"}})]){
  assert.equal(await createSightengineVideoScreen(settings,async()=>response)(bytes,signal()),"unavailable");
 }
});
test("partial screening requires separate complete moderator and review/reject prevent storage",async()=>{
 let checks=0;
 const full={prompt:async()=>null,media:async()=>{checks++;return {policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"allow"};}};
 assert.equal(combineSightengineVideoScreen(async()=>"partial_pass",null),null);
 for(const outcome of ["block","review","unavailable"]){
  const result=await screenApprovedVideo(bytes,combineSightengineVideoScreen(async()=>outcome,full),signal());
  assert.equal(result.status,outcome==="unavailable"?"unavailable":"blocked");
 }
 assert.equal(checks,0);
 assert.equal((await screenApprovedVideo(bytes,combineSightengineVideoScreen(async()=>"partial_pass",full),signal())).status,"allowed");
 assert.equal(checks,1);
});
