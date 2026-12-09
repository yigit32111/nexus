import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {imageCreationPrompt} from "../lib/chat/tool-intent.ts";
import {videoSampleTimes,parseVideoFrames} from "../lib/core/video-frame-contract.ts";
import {prepareChatAttachments} from "../lib/core/chat-attachments.ts";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
test("natural Turkish scenes with unseen subjects route directly, without an animal list",()=>{
 for(const q of ["Bana elinde çay tutan insan yap","Bana elinde kahve tutan yaşlı bir adam oluştur","Bana kucağında kitap taşıyan öğrenci yap"])assert.equal(imageCreationPrompt(q),q,q);
 for(const q of ["Bana elinde çay tutan insan hakkında hikaye yaz","Bana elinde çay tutan insan maketi yap","Bana elinde çay tutan insan görseli için prompt üret","Bana elinde çay tutan insan yapma","Bana elinde çay tutan insan resmi bul"])assert.equal(imageCreationPrompt(q),null,q);
});
test("six bounded chronological sample times; reject forged or oversized metadata",()=>{
 const timesMs=videoSampleTimes(12000);assert.deepEqual(timesMs,[1000,3000,5000,7000,9000,11000]);
 assert.deepEqual(parseVideoFrames({durationMs:12000,timesMs}),{durationMs:12000,timesMs});
 for(const v of [null,{durationMs:60001,timesMs},{durationMs:12000,timesMs:[1,2,3,4,5,6]},{durationMs:12000,timesMs,extra:"x"}])assert.equal(parseVideoFrames(v),null);
 assert.deepEqual(videoSampleTimes(999),[]);
});
test("server accepts only bounded JPEG frame package, never raw video as a chat attachment",async()=>{
 const jpeg="data:image/jpeg;base64,/9j/2Q==";
 const videoFrames={durationMs:12000,timesMs:videoSampleTimes(12000)};
 const file={name:"clip (video kareleri)",type:"image/jpeg",dataUrl:jpeg,videoFrames};
 const prepared=await prepareChatAttachments([file],async()=>{throw Error("PDF not expected");});
 assert.equal(prepared.ok,true);assert.equal(prepared.imageParts.length,1);
 assert.deepEqual(prepared.videoFrames,[{attachment:1,frames:videoFrames}]);
 for(const item of [{...file,videoFrames:{durationMs:999,timesMs:[]}},{...file,type:"video/mp4",dataUrl:"data:video/mp4;base64,AAAA"},{...file,type:"image/png",dataUrl:"data:image/png;base64,iVBORw0KGgo="}]){
  assert.equal((await prepareChatAttachments([item],async()=>"")).ok,false);
 }
});
test("transport uploads sampled image only, requires explicit send, and describes missing audio",()=>{
 const page=read("app/page.tsx"),client=read("lib/client/video-frames.ts"),route=read("app/api/chat/route.ts");
 assert.match(page,/added.push\(await extractVideoContactSheet\(file,controller.signal\)\)/);
 assert.match(page,/attachments: selectedFiles/);
 assert.doesNotMatch(client,/\bfetch\s*\(/);
 assert.match(client,/URL.revokeObjectURL\(url\)/);
 assert.match(route,/Ses, kesintisiz hareket ve kare aralarındaki olaylar mevcut değildir/);
 assert.match(route,/images: imageParts.length/);
 assert.doesNotMatch(route,/body.modelSupportsVision === true/);
});
