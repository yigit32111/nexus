import {parseClipTimeline,type ClipTimeline} from "../core/clip-timeline.ts";
/** Browser-local clip sampling: only a bounded JPEG contact sheet leaves the device. */
export const MAX_CLIP_BYTES=50*1024*1024;
export const MAX_CLIP_SECONDS=60;
export function isClipFile(file:{name:string;type:string}){
 return ["video/mp4","video/webm"].includes(file.type)||(!file.type||file.type==="application/octet-stream")&&/\.(mp4|webm)$/i.test(file.name);
}
export function clipSampleTimes(duration:number):number[]{
 if(!Number.isFinite(duration)||duration<=0||duration>MAX_CLIP_SECONDS)throw Error("clip_duration");
 return [0.125,0.375,0.625,0.875].map(f=>duration*f);
}
/** Probe up to twelve locations; retain one representative per quarter. */
export function clipProbeTimes(duration:number):number[]{
 clipSampleTimes(duration);return Array.from({length:12},(_,i)=>duration*(i+.5)/12);
}
export type ClipProbe={time:number;signature:Uint8ClampedArray;baseline:boolean};
export function clipFrameDistance(a:Uint8ClampedArray,b:Uint8ClampedArray):number{
 if(a.length!==b.length||!a.length||a.length%4!==0)throw Error("clip_signature");
 let diff=0;
 for(let i=0;i<a.length;i+=4)diff+=Math.abs(a[i]-b[i])+Math.abs(a[i+1]-b[i+1])+Math.abs(a[i+2]-b[i+2]);
 return diff/(a.length/4*3*255);
}
/** Coarse appearance-change heuristic, not motion tracking or cut detection.
 * Retain baseline on weak changes; guarantee temporal coverage. */
export function selectClipProbes<T extends ClipProbe>(probes:readonly T[],duration:number):T[]{
 clipSampleTimes(duration);
 const ordered=[...probes].sort((a,b)=>a.time-b.time);
 if(ordered.length>12||ordered.some(p=>!Number.isFinite(p.time)||p.time<0||p.time>=duration))throw Error("clip_probes");
 const selected:T[]=[];
 for(let quarter=0;quarter<4;quarter++){
  const candidates=ordered.filter(p=>Math.min(3,Math.floor(p.time/duration*4))===quarter);
  const baseline=candidates.find(p=>p.baseline);if(!baseline)throw Error("clip_baseline");
  let best=baseline,score=.12;
  for(const p of candidates){
   const index=ordered.indexOf(p);
   if(index===0)continue;
   const difference=clipFrameDistance(ordered[index-1].signature,p.signature);
   if(difference>score){best=p;score=difference;}
  }
  selected.push(best);
 }
 return selected;
}
function untilEvent(media:HTMLVideoElement,event:string,signal:AbortSignal,start?:()=>void):Promise<void>{
 return new Promise((resolve,reject)=>{
  const finish=(error?:unknown)=>{media.removeEventListener(event,done);media.removeEventListener("error",failed);signal.removeEventListener("abort",cancel);error?reject(error):resolve();};
  const done=()=>finish(),failed=()=>finish(Error("clip_decode")),cancel=()=>finish(signal.reason??Error("clip_timeout"));
  if(signal.aborted){cancel();return;}
  media.addEventListener(event,done,{once:true});media.addEventListener("error",failed,{once:true});signal.addEventListener("abort",cancel,{once:true});
  try{start?.();}catch(e){finish(e);}
 });
}
export async function extractClipSheet(file:File):Promise<{name:string;type:string;size:number;dataUrl:string;clipTimeline?:ClipTimeline}>{
 if(!isClipFile(file)||file.size<=0||file.size>MAX_CLIP_BYTES)throw Error("clip_size");
 const signal=AbortSignal.timeout(15000);
 const media=document.createElement("video");
 const url=URL.createObjectURL(file);
 media.preload="auto";media.muted=true;media.playsInline=true;
 try{
  await untilEvent(media,"loadeddata",signal,()=>{media.src=url;media.load();});
  const times=clipSampleTimes(media.duration);
  if(!media.videoWidth||!media.videoHeight||media.videoWidth>4096||media.videoHeight>4096)throw Error("clip_dimensions");
  const canvas=document.createElement("canvas");
  canvas.width=1280;canvas.height=800;
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("clip_canvas");
  ctx.fillStyle="#101010";ctx.fillRect(0,0,1280,800);
  ctx.fillStyle="#fff";ctx.font="22px sans-serif";
  ctx.fillText("VIDEO FRAME SAMPLES — 4 selected stills, no audio — "+media.duration.toFixed(2)+"s",16,28);
  const w=620,h=340,scale=Math.min(w/media.videoWidth,h/media.videoHeight);
  const dw=media.videoWidth*scale,dh=media.videoHeight*scale;
  const thumb=document.createElement("canvas");thumb.width=16;thumb.height=16;
  const small=thumb.getContext("2d",{willReadFrequently:true});if(!small)throw Error("clip_canvas");
  type Sample=ClipProbe&{actualTime:number;image:HTMLCanvasElement};
  const samples:Sample[]=[];
  async function capture(time:number,baseline:boolean,deadline:AbortSignal){
   deadline.throwIfAborted();
   if(Math.abs(media.currentTime-time)>0.0001)await untilEvent(media,"seeked",deadline,()=>{media.currentTime=time;});
   deadline.throwIfAborted();
   if(media.readyState<2)throw Error("clip_frame");
   const frame=document.createElement("canvas");frame.width=Math.max(1,Math.round(dw));frame.height=Math.max(1,Math.round(dh));
   const target=frame.getContext("2d");if(!target)throw Error("clip_canvas");
   target.drawImage(media,0,0,frame.width,frame.height);
   small!.drawImage(frame,0,0,16,16);
   samples.push({time,baseline,actualTime:media.currentTime,image:frame,signature:small!.getImageData(0,0,16,16).data});
  }
  // Capture the four guaranteed frames first. Optional probes can fail without losing them.
  for(const time of times)await capture(time,true,signal);
  const optional=AbortSignal.any([signal,AbortSignal.timeout(5000)]);
  try{
   for(const time of clipProbeTimes(media.duration)){
    if(times.some(t=>Math.abs(t-time)<0.00001))continue;
    await capture(time,false,optional);
   }
  }catch{/* already captured baseline remains usable */}
  const chosen=selectClipProbes(samples,media.duration);
  for(let i=0;i<chosen.length;i++){
   const frame=chosen[i],x=10+(i%2)*640,y=42+Math.floor(i/2)*375;
   ctx.drawImage(frame.image,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
   ctx.fillStyle="#fff";ctx.fillText("Frame "+(i+1)+" | "+frame.actualTime.toFixed(2)+"s",x+8,y+h+23);
  }
  // The required baseline is complete; an optional probe timeout must not discard it.
  const dataUrl=canvas.toDataURL("image/jpeg",0.8);
  if(!dataUrl.startsWith("data:image/jpeg;base64,")||dataUrl.length>1400000)throw Error("clip_sheet_size");
  const base64=dataUrl.slice(dataUrl.indexOf(",")+1);
  const size=Math.floor(base64.length*3/4)-(base64.endsWith("==")?2:base64.endsWith("=")?1:0);
  const name=file.name.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,140)+" [4 video karesi].jpg";
  const clipTimeline=parseClipTimeline({durationMs:Math.round(media.duration*1000),timesMs:chosen.map(frame=>Math.round(frame.actualTime*1000))});
  return {name,type:"image/jpeg",size,dataUrl,...(clipTimeline?{clipTimeline}:{})};
 }finally{media.pause();media.removeAttribute("src");media.load();URL.revokeObjectURL(url);}
}
