import test from "node:test";
import assert from "node:assert/strict";
import {execFileSync} from "node:child_process";
import {mkdtempSync,readFileSync,rmSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {inspectLocalVideo,extractLocalModerationFrames,extractLocalSpeechChannels} from "../lib/providers/local-media-inspector.ts";
test("real local decoder inspects synthetic clips and rejects malformed MP4",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"nexus-media-ci-"));
 try{
  for(const audio of [false,true]){
   const path=join(dir,audio?"audio.mp4":"silent.mp4");
   execFileSync("/usr/bin/ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=c=blue:s=64x64:r=12:d=1",...(audio?["-f","lavfi","-i","anullsrc=r=48000:cl=stereo","-shortest","-c:a","aac"]:[]),"-t","1","-c:v","mpeg4","-threads","1",path],{timeout:15000});
   const result=await inspectLocalVideo(readFileSync(path),new AbortController().signal);
   assert.equal(result.status,"decoded");
   assert.equal(result.moderation,"unavailable");
   assert.equal(result.inventory.streams[0].frames,12);
   assert.equal(result.inventory.streams.filter(s=>s.kind==="audio").length,audio?1:0);
   if(audio)assert.ok(result.inventory.streams[1].frames>0);
  }
  const broken=Uint8Array.from([0,0,0,12,102,116,121,112,105,115,111,109]);
  assert.equal((await inspectLocalVideo(broken,new AbortController().signal)).status,"unavailable");
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("all decoded frame ordinals exported as original-resolution PNGs",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"nexus-frame-ci-"));
 try{
  const path=join(dir,"clip.mp4");
  execFileSync("/usr/bin/ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=c=blue:s=64x64:r=12:d=1","-c:v","mpeg4","-threads","1",path],{timeout:15000});
  const result=await extractLocalModerationFrames(readFileSync(path),new AbortController().signal);
  assert.equal(result.status,"extracted");
  assert.equal(result.frames.length,12);
  assert.equal(result.moderation,"unavailable");
  for(const png of result.frames){
   assert.equal(Buffer.from(png).readUInt32BE(16),64);
   assert.equal(Buffer.from(png).readUInt32BE(20),64);
  }
 }finally{rmSync(dir,{recursive:true,force:true});}
});

test("stereo channels are exported separately for speech analysis",async()=>{
 const dir=mkdtempSync(join(tmpdir(),"nexus-speech-channel-ci-"));
 try{
  const path=join(dir,"clip.mp4");
  execFileSync("/usr/bin/ffmpeg",["-nostdin","-v","error","-f","lavfi","-i","color=c=blue:s=64x64:r=12:d=1","-f","lavfi","-i","aevalsrc=0.1*sin(440*2*PI*t)|0.1*sin(880*2*PI*t):s=48000:d=1","-t","1","-c:v","mpeg4","-c:a","aac","-threads","1",path],{timeout:15000});
  const result=await extractLocalSpeechChannels(readFileSync(path),new AbortController().signal);
  assert.equal(result.status,"extracted");
  assert.deepEqual(result.channels.map(x=>[x.stream,x.channel]),[[1,0],[1,1]]);
  assert.notDeepEqual(result.channels[0].wav,result.channels[1].wav);
  assert.equal(result.moderation,"unavailable");
 }finally{rmSync(dir,{recursive:true,force:true});}
});
