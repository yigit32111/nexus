import test from "node:test";
import assert from "node:assert/strict";
import {screenVideoRequest,screenVideoOutput,screenApprovedVideo,VIDEO_SAFETY_POLICY} from "../lib/providers/video-safety.ts";
const models=[{id:"fixture/video",name:"Fixture",durations:[4],ratios:["16:9"],resolutions:["720p"],audio:false,pricingSkus:{}}];
const req={model:"fixture/video",prompt:"A paper boat",duration:4,aspect_ratio:"16:9",resolution:"720p",generate_audio:false};
const bytes=new Uint8Array([0,0,0,12,102,116,121,112,105,115,111,109]);
const signal=()=>new AbortController().signal;
const result=(coverage,decision="allow")=>({policy:VIDEO_SAFETY_POLICY,coverage,complete:true,decision});
const good={prompt:async()=>result("prompt"),media:async()=>result("video_and_audio")};
test("prompt requires trusted complete verdict and exact validated request",async()=>{
 assert.equal((await screenVideoRequest({...req,decision:"allow"},models,null,signal())).status,"unavailable");
 assert.equal((await screenVideoRequest({...req,duration:99},models,good,signal())).status,"invalid");
 const approved=await screenVideoRequest({...req,prompt:" A paper boat ",decision:"allow"},models,good,signal());
 assert.equal(approved.status,"allowed");assert.deepEqual(approved.request,req);assert.ok(Object.isFrozen(approved.request));
});
test("blocked, incomplete, wrong policy and thrown checks fail closed",async()=>{
 for(const v of [null,true,{...result("prompt"),complete:false},{...result("prompt"),policy:"old"},result("media"),result("prompt","review")]){
  assert.equal((await screenVideoRequest(req,models,{...good,prompt:async()=>v},signal())).status,"unavailable");
 }
 assert.equal((await screenVideoRequest(req,models,{...good,prompt:async()=>result("prompt","block")},signal())).status,"blocked");
 assert.equal((await screenVideoRequest(req,models,{...good,prompt:async()=>{throw Error("private fixture");}},signal())).status,"unavailable");
});
test("timeout and abort resolve even for a noncooperative moderator",async()=>{
 const hung={...good,prompt:()=>new Promise(()=>{})};
 assert.equal((await screenVideoRequest(req,models,hung,signal(),10)).status,"unavailable");
 const c=new AbortController();const pending=screenVideoRequest(req,models,hung,c.signal);
 c.abort();assert.equal((await pending).status,"unavailable");
});
test("video output requires full media coverage; format alone is not enough",async()=>{
 assert.equal(await screenVideoOutput(bytes,null,signal()),"unavailable");
 assert.equal(await screenVideoOutput(new Uint8Array(12),good,signal()),"unavailable");
 assert.equal(await screenVideoOutput(bytes,{...good,media:async()=>result("video_only")},signal()),"unavailable");
 assert.equal(await screenVideoOutput(bytes,{...good,media:async()=>result("video_and_audio","block")},signal()),"blocked");
 assert.equal(await screenVideoOutput(bytes,good,signal()),"allowed");
 const changed=Uint8Array.from(bytes);
 assert.equal(await screenVideoOutput(changed,{...good,media:async()=>{changed[0]=1;return result("video_and_audio");}},signal()),"unavailable");
});

test("simultaneous mutations to original and classifier input cannot authorize changed media",async()=>{
 const original=Uint8Array.from(bytes);
 const verdict=await screenApprovedVideo(original,{...good,media:async(input)=>{original[0]=1;input[0]=1;return result("video_and_audio");}},signal());
 assert.equal(verdict.status,"unavailable");
});
test("approved snapshot is independent of retained caller and classifier references",async()=>{
 const original=Uint8Array.from(bytes);let classifierInput;
 const verdict=await screenApprovedVideo(original,{...good,media:async(input)=>{classifierInput=input;return result("video_and_audio");}},signal());
 assert.equal(verdict.status,"allowed");
 original[0]=1;classifierInput[0]=2;
 assert.deepEqual(verdict.bytes,bytes);
});
