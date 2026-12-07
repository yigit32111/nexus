import {execFile} from "node:child_process";
import {mkdtemp,writeFile,rm,readdir,readFile,stat} from "node:fs/promises";
import {tmpdir} from "node:os";
import {join} from "node:path";
import {createHash} from "node:crypto";
import {validVideoBytes} from "./video-assets.ts";

const MAX_SECONDS=30,MAX_DIMENSION=1920,MAX_PIXELS=1920*1080,MAX_FRAMES=1800;
type Stream={index:number;kind:"video"|"audio";frames:number|null;width?:number;height?:number;channels?:number;sampleRate?:number};
type Inventory={duration:number;streams:Stream[]};
const obj=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
function positiveInt(value:unknown,max:number):number|null{
 const n=typeof value==="string"&&/^\d{1,10}$/.test(value)?Number(value):value;
 return typeof n==="number"&&Number.isSafeInteger(n)&&n>=1&&n<=max?n:null;
}
function duration(value:unknown){
 if(typeof value!=="string"||!/^\d{1,6}(?:\.\d{1,9})?$/.test(value))return null;
 const n=Number(value);
 return Number.isFinite(n)&&n>0&&n<=MAX_SECONDS?n:null;
}
/** A conservative inventory, not a content classification or safety verdict. */
export function parseLocalMediaInventory(raw:unknown,counted:boolean):Inventory|null{
 if(!obj(raw)||!obj(raw.format)||!Array.isArray(raw.streams)||raw.streams.length<1||raw.streams.length>3)return null;
 const seconds=duration(raw.format.duration);
 if(seconds===null||typeof raw.format.format_name!=="string"||!raw.format.format_name.split(",").includes("mp4"))return null;
 const streams:Stream[]=[];
 for(const item of raw.streams){
  if(!obj(item)||typeof item.index!=="number"||!Number.isSafeInteger(item.index)||item.index<0||item.index>2||streams.some(s=>s.index===item.index)||!obj(item.disposition)||item.disposition.attached_pic!==0)return null;
  const length=duration(item.duration);
  if(length===null||length>seconds+0.1)return null;
  if(item.codec_type==="video"){
   const width=positiveInt(item.width,MAX_DIMENSION),height=positiveInt(item.height,MAX_DIMENSION);
   if(width===null||height===null||width*height>MAX_PIXELS||streams.some(s=>s.kind==="video"))return null;
   if(typeof item.avg_frame_rate!=="string"||!/^\d{1,9}\/\d{1,9}$/.test(item.avg_frame_rate))return null;
   const [num,den]=item.avg_frame_rate.split("/").map(Number);
   if(!den||!num||num/den>60)return null;
   const frames=counted?positiveInt(item.nb_read_frames,MAX_FRAMES):null;
   if(counted&&frames===null)return null;
   streams.push({index:item.index,kind:"video",frames,width,height});
  }else if(item.codec_type==="audio"){
   const channels=positiveInt(item.channels,8),sampleRate=positiveInt(item.sample_rate,96000),frames=counted?positiveInt(item.nb_read_frames,1000000):null;
   if(channels===null||sampleRate===null||counted&&frames===null)return null;
   streams.push({index:item.index,kind:"audio",frames,channels,sampleRate});
  }else return null;
 }
 if(!streams.some(s=>s.kind==="video"))return null;
 return {duration:seconds,streams:streams.sort((a,b)=>a.index-b.index)};
}
const inputArgs=["-protocol_whitelist","file,pipe","-f","mov","-enable_drefs","0","-use_absolute_path","0","-err_detect","explode","-threads","1"];
function run(binary:"/usr/bin/ffprobe"|"/usr/bin/ffmpeg",args:string[],dir:string,signal:AbortSignal):Promise<string>{
 return new Promise((resolve,reject)=>{
  if(signal.aborted){reject(Error("MEDIA_ABORT"));return;}
  execFile(binary,args,{cwd:dir,env:{NODE_ENV:"production",PATH:"/usr/bin:/bin",LANG:"C",LC_ALL:"C",HOME:dir},encoding:"utf8",maxBuffer:128*1024,timeout:20000,killSignal:"SIGKILL",signal,windowsHide:true},(error,stdout,stderr)=>{
   if(error||stderr.trim()||signal.aborted)reject(Error("MEDIA_PROCESS"));
   else resolve(stdout);
  });
 });
}
let inspecting=false;
/** Offline/isolated-worker primitive only. No production route calls it.
 * A successful decode only establishes an inventory; never approve content from it. */
export async function inspectLocalVideo(bytes:Uint8Array,parent:AbortSignal){
 if(inspecting||parent.aborted||!validVideoBytes(bytes))return {status:"unavailable"} as const;
 inspecting=true;
 let dir:string|undefined;
 const signal=AbortSignal.any([parent,AbortSignal.timeout(30000)]);
 try{
  const snapshot=Uint8Array.from(bytes);
  const hash=createHash("sha256").update(snapshot).digest("hex");
  dir=await mkdtemp(join(tmpdir(),"nexus-safety-"));
  await writeFile(join(dir,"input.mp4"),snapshot,{mode:0o600,flag:"wx",signal});
  const probe=(count:boolean)=>run("/usr/bin/ffprobe",["-v","error","-max_alloc","67108864",...inputArgs,...(count?["-count_frames"]:[]),"-show_streams","-show_format","-of","json","input.mp4"],dir!,signal);
  const metadata=parseLocalMediaInventory(JSON.parse(await probe(false)),false);
  if(!metadata||signal.aborted)return {status:"unavailable"} as const;
  const inventory=parseLocalMediaInventory(JSON.parse(await probe(true)),true);
  if(!inventory||inventory.duration!==metadata.duration||JSON.stringify(inventory.streams.map(s=>({...s,frames:null})))!==JSON.stringify(metadata.streams)||signal.aborted)return {status:"unavailable"} as const;
  await run("/usr/bin/ffmpeg",["-nostdin","-hide_banner","-v","error","-xerror","-max_alloc","67108864",...inputArgs,"-i","input.mp4","-map","0:v:0","-map","0:a?","-threads","1","-f","null","-"],dir,signal);
  if(signal.aborted||createHash("sha256").update(bytes).digest("hex")!==hash)return {status:"unavailable"} as const;
  return {status:"decoded",sha256:hash,inventory,moderation:"unavailable"} as const;
 }catch{return {status:"unavailable"} as const;}
 finally{
  try{if(dir)await rm(dir,{recursive:true,force:true});}catch{/* temp cleanup must also be enforced by the isolated worker */}
  inspecting=false;
 }
}

/** Offline worker only. Export all original decoded frames of small clips,
 * never sample and never return partial frame sets as complete. */
export async function extractLocalModerationFrames(bytes:Uint8Array,parent:AbortSignal){
 const unavailable={status:"unavailable"} as const;
 if(parent.aborted||!validVideoBytes(bytes))return unavailable;
 const signal=AbortSignal.any([parent,AbortSignal.timeout(30000)]);
 const snapshot=Uint8Array.from(bytes);
 const decoded=await inspectLocalVideo(snapshot,signal);
 if(decoded.status!=="decoded"||signal.aborted)return unavailable;
 const stream=decoded.inventory.streams.find(s=>s.kind==="video");
 if(!stream||!stream.frames||stream.frames>120)return unavailable;
 let dir:string|undefined;
 try{
  dir=await mkdtemp(join(tmpdir(),"nexus-frames-"));
  await writeFile(join(dir,"input.mp4"),snapshot,{mode:0o600,flag:"wx",signal});
  await run("/usr/bin/ffmpeg",["-nostdin","-hide_banner","-v","error","-xerror","-max_alloc","67108864",...inputArgs,"-i","input.mp4","-map","0:v:0","-an","-fps_mode","passthrough","-threads","1","-c:v","png","-start_number","0","frame-%06d.png"],dir,signal);
  const files=(await readdir(dir)).filter(n=>n!=="input.mp4").sort();
  if(files.length!==stream.frames||signal.aborted)return unavailable;
  const frames:Uint8Array[]=[];let total=0;
  for(let i=0;i<files.length;i++){
   if(files[i]!=="frame-"+String(i).padStart(6,"0")+".png")return unavailable;
   const path=join(dir,files[i]),info=await stat(path);
   total+=info.size;
   if(!info.isFile()||info.size<33||info.size>2*1024*1024||total>12*1024*1024)return unavailable;
   const frame=await readFile(path,{signal});
   if(frame.length!==info.size)return unavailable;
   frames.push(frame);
  }
  if(signal.aborted||createHash("sha256").update(bytes).digest("hex")!==decoded.sha256)return unavailable;
  return {status:"extracted",sha256:decoded.sha256,frames,inventory:decoded.inventory,moderation:"unavailable"} as const;
 }catch{return unavailable;}
 finally{if(dir)try{await rm(dir,{recursive:true,force:true});}catch{/* isolated worker cleanup */}}
}

/** Extract one bounded mono speech-analysis WAV per decoded audio channel.
 * Resampling is for ASR only; this does not establish non-speech coverage. */
export async function extractLocalSpeechChannels(bytes:Uint8Array,parent:AbortSignal){
 const unavailable={status:"unavailable"} as const;
 if(parent.aborted||!validVideoBytes(bytes))return unavailable;
 const signal=AbortSignal.any([parent,AbortSignal.timeout(30000)]);
 const snapshot=Uint8Array.from(bytes);
 const decoded=await inspectLocalVideo(snapshot,signal);
 if(decoded.status!=="decoded"||signal.aborted)return unavailable;
 const streams=decoded.inventory.streams.filter(s=>s.kind==="audio");
 if(streams.reduce((n,s)=>n+(s.channels??0),0)>8)return unavailable;
 let dir:string|undefined;
 try{
  dir=await mkdtemp(join(tmpdir(),"nexus-speech-channels-"));
  await writeFile(join(dir,"input.mp4"),snapshot,{mode:0o600,flag:"wx",signal});
  const channels:{stream:number;channel:number;wav:Uint8Array}[]=[];
  for(const stream of streams){
   if(!stream.channels)return unavailable;
   for(let channel=0;channel<stream.channels;channel++){
    if(signal.aborted)return unavailable;
    const name="speech-"+stream.index+"-"+channel+".wav";
    await run("/usr/bin/ffmpeg",["-nostdin","-hide_banner","-v","error","-xerror","-max_alloc","67108864",...inputArgs,"-i","input.mp4","-map","0:"+stream.index,"-vn","-af","pan=mono|c0=c"+channel,"-ar","16000","-c:a","pcm_s16le","-threads","1",name],dir,signal);
    const path=join(dir,name),info=await stat(path);
    if(!info.isFile()||info.size<44||info.size>1000000)return unavailable;
    const wav=await readFile(path,{signal});
    if(wav.length!==info.size||wav.toString("ascii",0,4)!=="RIFF"||wav.toString("ascii",8,12)!=="WAVE")return unavailable;
    channels.push({stream:stream.index,channel,wav});
   }
  }
  if(signal.aborted||createHash("sha256").update(bytes).digest("hex")!==decoded.sha256)return unavailable;
  return {status:"extracted",sha256:decoded.sha256,channels,inventory:decoded.inventory,moderation:"unavailable"} as const;
 }catch{return unavailable;}
 finally{if(dir)try{await rm(dir,{recursive:true,force:true});}catch{/* isolated worker cleanup */}}
}
