import test from "node:test";
import assert from "node:assert/strict";
import {isClipFile,clipSampleTimes,MAX_CLIP_SECONDS} from "../lib/chat/clip-frames.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
test("clip input is limited to supported file types and duration",()=>{
 for(const file of [{name:"clip.mp4",type:"video/mp4"},{name:"clip.webm",type:""},{name:"clip.webm",type:"video/webm"}])assert.equal(isClipFile(file),true);
 for(const file of [{name:"clip.mp4",type:"text/plain"},{name:"clip.mov",type:"video/quicktime"}])assert.equal(isClipFile(file),false);
 assert.deepEqual(clipSampleTimes(8),[1,3,5,7]);
 for(const n of [0,-1,Infinity,NaN,MAX_CLIP_SECONDS+1])assert.throws(()=>clipSampleTimes(n));
});
test("contact sheet uses existing image routing with explicit sampling limitation",async()=>{
 const unused=async()=>{throw Error("unexpected PDF")};
 const r=await prepareChatAttachments([{name:"clip [4 video karesi].jpg",type:"image/jpeg",dataUrl:"data:image/jpeg;base64,"+Buffer.from([255,216,255,217]).toString("base64")}],unused);
 assert.equal(r.ok,true);assert.equal(r.imageParts.length,1);assert.match(r.extractedTexts[0],/tam video veya ses kaydı değildir/);
 const raw=await prepareChatAttachments([{name:"clip.mp4",type:"video/mp4",dataUrl:"data:video/mp4;base64,YWJj"}],unused);
 assert.equal(raw.ok,false);
});
