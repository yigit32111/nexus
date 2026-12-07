import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {screenHybridVideo} from "../lib/providers/hybrid-video-screen.ts";
const bytes=Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]);
const sha256=createHash("sha256").update(bytes).digest("hex");
const inventory={duration:1,streams:[{index:0,kind:"video",frames:2,width:64,height:64},{index:1,kind:"audio",frames:10,channels:2,sampleRate:16000}]};
const ops=()=>({frames:async()=>({status:"extracted",sha256,frames:[new Uint8Array(33),new Uint8Array(33)],inventory,moderation:"unavailable"}),audio:async()=>({status:"extracted",sha256,channels:[{stream:1,channel:0,wav:new Uint8Array(44)},{stream:1,channel:1,wav:new Uint8Array(44)}],inventory,moderation:"unavailable"}),image:async()=>"partial_pass",speech:async()=>({status:"transcribed",text:"A blue sky",moderation:"unavailable"}),text:async()=>"pass"});
const screen=(o)=>screenHybridVideo(bytes,o,new AbortController().signal);
test("every frame and channel is checked without any complete approval",async()=>{
 assert.deepEqual(await screen(ops()),{status:"partial_pass",frames:2,audioChannels:2});
});
test("missing channel stops before provider requests",async()=>{
 const o=ops(),original=o.audio;o.audio=async()=>{const r=await original();r.channels.pop();return r;};o.image=async()=>assert.fail("unexpected call");
 assert.equal((await screen(o)).status,"unavailable");
});
test("blocked image or speech prevents delivery",async()=>{
 assert.equal((await screen({...ops(),image:async()=>"block"})).status,"blocked");
 assert.equal((await screen({...ops(),text:async()=>"block"})).status,"blocked");
});
test("uncertain speech and mismatched media digest never pass",async()=>{
 assert.equal((await screen({...ops(),speech:async()=>({status:"unavailable"})})).status,"unavailable");
 const o=ops(),f=o.frames;o.frames=async()=>({...await f(),sha256:"b".repeat(64)});
 assert.equal((await screen(o)).status,"unavailable");
});
