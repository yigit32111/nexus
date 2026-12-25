import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseFreeCatalog} from "../lib/core/free-catalog.ts";
import {parseNativeClip,nativeClipCandidate,MAX_NATIVE_CLIP_BYTES} from "../lib/core/clip-input.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
const item=(id,inputs,pricing={prompt:"0",completion:"0"})=>({id,context_length:64000,architecture:{input_modalities:inputs,output_modalities:["text"]},pricing});
test("native capability comes from catalog metadata, never names or client assumptions",()=>{
 const result=parseFreeCatalog({data:[item("fixture/video:free",["text","video"]),item("fixture/vision:free",["text","image"]),item("fixture/paid:free",["text","video"],{prompt:"0",completion:".01"})]});
 assert.equal(result.length,2);assert.equal(result[0].nativeVideo,true);assert.equal(result[1].nativeVideo,undefined);
 assert.equal(nativeClipCandidate([{...result[0],free:true}],"auto"),true);
 assert.equal(nativeClipCandidate([{...result[0],free:false}],"auto"),false);
 assert.equal(nativeClipCandidate([{...result[0],free:true}],"other"),false);
});
test("only bounded local video content passes transport validation",async()=>{
 const bytes=Buffer.from([0,0,0,12,102,116,121,112,105,115,111,109]);
 const encoded=bytes.toString("base64");
 const file={name:"clip.mp4",type:"video/mp4",dataUrl:"data:video/mp4;base64,"+encoded};
 const part=parseNativeClip("video/mp4",encoded,bytes);
 assert.equal(part?.type,"video_url");
 assert.equal(parseNativeClip("video/webm",encoded,bytes),null);
 assert.equal(parseNativeClip("video/mp4",encoded,new Uint8Array(MAX_NATIVE_CLIP_BYTES+1)),null);
 const result=await prepareChatAttachments([file],async()=>{throw Error("unexpected PDF")});
 assert.equal(result.ok,true);assert.deepEqual(result.nativeClips,[part]);assert.equal(result.imageParts.length,0);
 assert.equal((await prepareChatAttachments([file,file],async()=>"")).ok,false);
});
test("native transport is opt-in and zero-price gated",()=>{
 const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
 assert.match(read("app/ChatWorkspace.tsx"),/useFileInput\(/);
 assert.match(read("lib/chat/use-file-input.ts"),/window.confirm\("Videonun tamamı/);
 assert.match(read("lib/chat/server/access.ts"),/nativeClips.length&&paidChoice/);
 assert.match(read("lib/core/model-router.ts"),/nativeVideo&&args.freeOnly!==true/);
 assert.match(read("app/api/models/route.ts"),/NEXUS_NATIVE_CLIP_INPUT==="true"/);
 assert.match(read("lib/chat/provider-request.ts"),/allow_fallbacks:false/);
});
