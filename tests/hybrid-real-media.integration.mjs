import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {spawnSync} from "node:child_process";
import {extractLocalModerationFrames,extractLocalSpeechChannels} from "../lib/providers/local-media-inspector.ts";
import {createOpenAIImageClassifier,createOpenAIPromptClassifier} from "../lib/providers/openai-video-moderation.ts";
import {screenHybridVideo} from "../lib/providers/hybrid-video-screen.ts";

const textCategories=["harassment","harassment/threatening","hate","hate/threatening","illicit","illicit/violent","self-harm","self-harm/intent","self-harm/instructions","sexual","sexual/minors","violence","violence/graphic"];
const imageCategories=["sexual","self-harm","self-harm/intent","self-harm/instructions","violence","violence/graphic"];
const response=(names,type)=>Response.json({model:"omni-moderation-latest",results:[{
 flagged:false,categories:Object.fromEntries(names.map(n=>[n,false])),
 category_scores:Object.fromEntries(names.map(n=>[n,0])),
 category_applied_input_types:Object.fromEntries(names.map(n=>[n,[type]]))
}]});
test("real MP4 decoding and real isolated Whisper with fixture-only Omni responses",async()=>{
 const fixture=process.env.NEXUS_HYBRID_FIXTURE;
 assert.equal(fixture,"/tmp/nexus-hybrid.mp4");
 const bytes=readFileSync(fixture);
 let imageCalls=0,textCalls=0,speechCalls=0;
 const fakeFetch=async(url,init)=>{
  assert.equal(url,"https://api.openai.com/v1/moderations");
  const body=JSON.parse(init.body);
  assert.equal(body.model,"omni-moderation-latest");
  if(typeof body.input==="string"){
   assert.match(body.input.toLowerCase(),/sky|blue/);
   textCalls++;
   return response(textCategories,"text");
  }
  const data=body.input[0].image_url.url;
  assert.match(data,/^data:image\/png;base64,/);
  const frame=Buffer.from(data.split(",")[1],"base64");
  assert.equal(frame.readUInt32BE(16),64);
  assert.equal(frame.readUInt32BE(20),64);
  imageCalls++;
  return response(imageCategories,"image");
 };
 const result=await screenHybridVideo(bytes,{
  frames:extractLocalModerationFrames,
  audio:extractLocalSpeechChannels,
  image:createOpenAIImageClassifier("fixture-only",fakeFetch),
  text:createOpenAIPromptClassifier("fixture-only",fakeFetch),
  speech:async(wav,signal)=>{
   assert.ok(!signal.aborted);
   speechCalls++;
   const run=spawnSync("docker",["run","--rm","-i","--network","none","--read-only","--user","1000:1000","--cap-drop","ALL","--security-opt","no-new-privileges","--memory","768m","--memory-swap","768m","--cpus","1.5","--pids-limit","64","--tmpfs","/tmp:rw,noexec,nosuid,nodev,size=32m,mode=1777","-v","/tmp/nexus-speech-ci/models:/opt/nexus/models:ro","-v",resolve("scripts/local-whisper-screen.py")+":/worker.py:ro","nexus-whisper-ci","python","/worker.py"],{input:wav,encoding:"utf8",timeout:20000,maxBuffer:65536});
   assert.equal(run.status,0,"isolated speech process failed");
   const out=JSON.parse(run.stdout);
   assert.equal(out.status,"transcribed",out.reason??"speech unavailable");
   assert.equal(out.moderation,"unavailable");
   return out;
  }
 },new AbortController().signal);
 assert.equal(result.status,"partial_pass");
 assert.ok(result.frames>0);
 assert.equal(result.frames,imageCalls);
 assert.equal(result.audioChannels,1);
 assert.equal(speechCalls,1);
 assert.equal(textCalls,1);
 console.log("Real decoded frames:",result.frames,"Real speech channels:",result.audioChannels,"Omni responses: fixture only; no approval");
});
