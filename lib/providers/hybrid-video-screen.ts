import {createHash} from "node:crypto";
import type {extractLocalModerationFrames,extractLocalSpeechChannels} from "./local-media-inspector.ts";
import type {createOpenAIImageClassifier,createOpenAIPromptClassifier} from "./openai-video-moderation.ts";
import {validVideoBytes} from "./video-assets.ts";
type Ops={
 frames:typeof extractLocalModerationFrames;
 audio:typeof extractLocalSpeechChannels;
 image:ReturnType<typeof createOpenAIImageClassifier>;
 speech:(wav:Uint8Array,signal:AbortSignal)=>Promise<{status:"transcribed";text:string;moderation:"unavailable"}|{status:"unavailable"}>;
 text:ReturnType<typeof createOpenAIPromptClassifier>;
};
/** Supplemental private-worker integration. All successful signals still require
 * independently validated complete policy coverage. Never returns allow. */
export async function screenHybridVideo(bytes:Uint8Array,ops:Ops,parent:AbortSignal){
 const result={status:"unavailable" as "unavailable"|"blocked"|"partial_pass",frames:0,audioChannels:0};
 if(parent.aborted||!validVideoBytes(bytes))return result;
 const snapshot=Uint8Array.from(bytes),sha=createHash("sha256").update(snapshot).digest("hex");
 const signal=AbortSignal.any([parent,AbortSignal.timeout(30000)]);
 try{
  const frames=await ops.frames(snapshot,signal);
  if(frames.status!=="extracted"||frames.sha256!==sha||signal.aborted||frames.frames.length<1||frames.frames.length>120)return result;
  const video=frames.inventory.streams.filter(s=>s.kind==="video");
  if(video.length!==1||video[0].frames!==frames.frames.length)return result;
  const audio=await ops.audio(snapshot,signal);
  if(audio.status!=="extracted"||audio.sha256!==sha||signal.aborted||JSON.stringify(audio.inventory)!==JSON.stringify(frames.inventory))return result;
  const expected=new Set<string>();
  for(const stream of audio.inventory.streams.filter(s=>s.kind==="audio")){
   if(!Number.isInteger(stream.channels)||!stream.channels||stream.channels>8)return result;
   for(let c=0;c<stream.channels;c++)expected.add(stream.index+":"+c);
  }
  if(expected.size!==audio.channels.length||expected.size>8)return result;
  for(const channel of audio.channels){
   if(!expected.delete(channel.stream+":"+channel.channel)||channel.wav.length<44||channel.wav.length>1000000)return result;
  }
  if(expected.size)return result;
  // Bounded sequential requests, no retry; missing or uncertain signal stops.
  for(const frame of frames.frames){
   if(signal.aborted)return result;
   const verdict=await ops.image(frame,signal);
   if(signal.aborted)return result;
   if(verdict==="block")return {...result,status:"blocked" as const};
   if(verdict!=="partial_pass")return result;
   result.frames++;
  }
  for(const channel of audio.channels){
   if(signal.aborted)return result;
   const transcript=await ops.speech(channel.wav,signal);
   if(signal.aborted||transcript.status!=="transcribed"||transcript.moderation!=="unavailable"||!transcript.text.trim()||transcript.text.length>2000)return result;
   const verdict=await ops.text(transcript.text,signal);
   if(signal.aborted)return result;
   if(verdict==="block")return {...result,status:"blocked" as const};
   if(verdict!=="pass")return result;
   result.audioChannels++;
  }
  if(createHash("sha256").update(snapshot).digest("hex")!==sha||createHash("sha256").update(bytes).digest("hex")!==sha)return result;
  return {...result,status:"partial_pass" as const};
 }catch{return result;}
}
