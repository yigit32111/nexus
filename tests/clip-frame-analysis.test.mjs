import {parseClipTimeline,clipTimelineInstruction} from "../lib/core/clip-timeline.ts";
import test from "node:test";
import assert from "node:assert/strict";
import {isClipFile,clipSampleTimes,MAX_CLIP_SECONDS,clipProbeTimes,clipFrameDistance,selectClipProbes} from "../lib/chat/clip-frames.ts";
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

const pixel=(r,g=r,b=r)=>new Uint8ClampedArray([r,g,b,255]);
const probes=(values)=>clipProbeTimes(12).map((time,i)=>({time,signature:pixel(values[i]),baseline:i%3===1}));
test("static scenes retain baseline and every quarter remains represented",()=>{
 assert.deepEqual(clipProbeTimes(12),Array.from({length:12},(_,i)=>i+.5));
 const all=probes(Array(12).fill(50));
 assert.deepEqual(selectClipProbes(all,12).map(p=>p.time),[1.5,4.5,7.5,10.5]);
 assert.deepEqual(selectClipProbes(all.filter(p=>p.baseline),12).map(p=>p.time),[1.5,4.5,7.5,10.5]);
});
test("strong sampled changes replace redundant baseline in the same quarter",()=>{
 const all=probes([0,0,255,255,255,0,0,0,0,0,0,0]);
 assert.deepEqual(selectClipProbes(all,12).map(p=>p.time),[2.5,5.5,7.5,10.5]);
 assert.equal(clipFrameDistance(pixel(0),pixel(255)),1);
 assert.equal(clipFrameDistance(pixel(50),pixel(50)),0);
 assert.throws(()=>selectClipProbes(all.slice(0,6),12));
});
test("weak lighting changes do not replace baseline",()=>{
 const all=probes([0,5,10,15,20,25,30,35,40,45,50,55]);
 assert.deepEqual(selectClipProbes(all,12).map(p=>p.time),[1.5,4.5,7.5,10.5]);
});

test("timeline metadata is strictly bounded and chronological",()=>{
 const valid={durationMs:8000,timesMs:[1000,3000,5000,7000]};
 assert.deepEqual(parseClipTimeline(valid),valid);
 for(const bad of [null,{...valid,durationMs:60001},{...valid,timesMs:[1,2,2,4]},{...valid,timesMs:[1,3,2,4]},{...valid,timesMs:[1,2,3,8001]},{...valid,timesMs:[1,2,3,4.5]},{...valid,extra:"x"}])assert.equal(parseClipTimeline(bad),null);
});
test("clip timeline remains bound to its actual attachment and image index",async()=>{
 const timeline={durationMs:8000,timesMs:[1000,3000,5000,7000]};
 const file={name:"clip [4 video karesi].jpg",type:"image/jpeg",dataUrl:"data:image/jpeg;base64,"+Buffer.from([255,216,255,217]).toString("base64"),clipTimeline:timeline};
 const image={name:"image.jpg",type:"image/jpeg",dataUrl:file.dataUrl};
 const r=await prepareChatAttachments([image,file],async()=>{throw Error("unexpected PDF")});
 assert.equal(r.ok,true);assert.deepEqual(r.clipReferences,[{attachment:2,image:2,timeline}]);
 const instruction=clipTimelineInstruction(r.clipReferences);
 assert.match(instruction,/yaklaşık konumlardır/);assert.match(instruction,/kesintisiz hareketi/);assert.match(instruction,/"attachment":2/);
 assert.equal(clipTimelineInstruction([]),"");
 for(const invalid of [{...file,name:"ordinary.jpg"},{...file,clipTimeline:{...timeline,timesMs:[1,2,3,3]}}])assert.equal((await prepareChatAttachments([invalid],async()=>"")).ok,false);
});
