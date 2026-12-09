import type {UploadAttachment} from "../../types/nexus";
import {VIDEO_MAX_BYTES,VIDEO_MAX_DURATION_MS,videoSampleTimes} from "../core/video-frame-contract";
export function isSupportedVideoFile(file:Pick<File,"name"|"type">){
 return ["video/mp4","video/webm","video/quicktime"].includes(file.type)||
  (!file.type||file.type==="application/octet-stream")&&/\.(mp4|webm|mov)$/i.test(file.name);
}
function mediaEvent(video:HTMLVideoElement,event:string,signal:AbortSignal,action?:()=>void){
 return new Promise<void>((resolve,reject)=>{
  if(signal.aborted){reject(signal.reason);return;}
  const cleanup=()=>{video.removeEventListener(event,done);video.removeEventListener("error",failed);signal.removeEventListener("abort",aborted);};
  const done=()=>{cleanup();resolve();};
  const failed=()=>{cleanup();reject(new Error("Video biçimi bu tarayıcıda okunamadı."));};
  const aborted=()=>{cleanup();reject(signal.reason);};
  video.addEventListener(event,done,{once:true});video.addEventListener("error",failed,{once:true});signal.addEventListener("abort",aborted,{once:true});
  try{action?.();}catch(error){cleanup();reject(error);}
 });
}
/** Decode only a short local clip into a bounded JPEG contact sheet. The raw
 * video, audio track, original blob URL and browser metadata are never uploaded. */
export async function extractVideoContactSheet(file:File,outer:AbortSignal):Promise<UploadAttachment>{
 if(!isSupportedVideoFile(file)||!file.size||file.size>VIDEO_MAX_BYTES)throw Error("MP4, MOV veya WebM video en fazla 32 MB olabilir.");
 const deadline=AbortSignal.timeout(25000);
 const signal=AbortSignal.any([outer,deadline]);
 signal.throwIfAborted();
 const video=document.createElement("video");
 video.preload="auto";video.muted=true;video.playsInline=true;
 const url=URL.createObjectURL(file);
 let canvas:HTMLCanvasElement|undefined;
 try{
  await mediaEvent(video,"loadedmetadata",signal,()=>{video.src=url;});
  const durationMs=Math.floor(video.duration*1000);
  const timesMs=videoSampleTimes(durationMs);
  if(!timesMs.length||durationMs>VIDEO_MAX_DURATION_MS||!video.videoWidth||!video.videoHeight)throw Error("Video 1–60 saniye olmalı ve görüntü içermeli.");
  const w=640,h=360,label=28;
  canvas=document.createElement("canvas");canvas.width=w*2;canvas.height=(h+label)*3;
  const ctx=canvas.getContext("2d");if(!ctx)throw Error("Video kareleri hazırlanamadı.");
  ctx.fillStyle="#111";ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.font="16px sans-serif";ctx.fillStyle="#fff";
  const scale=Math.min(w/video.videoWidth,h/video.videoHeight);
  const dw=Math.max(1,Math.round(video.videoWidth*scale)),dh=Math.max(1,Math.round(video.videoHeight*scale));
  for(const [i,t] of timesMs.entries()){
   signal.throwIfAborted();
   await mediaEvent(video,"seeked",signal,()=>{video.currentTime=t/1000;});
   if(video.readyState<2)await mediaEvent(video,"loadeddata",signal);
   signal.throwIfAborted();
   const x=(i%2)*w,y=Math.floor(i/2)*(h+label);
   ctx.drawImage(video,x+Math.floor((w-dw)/2),y+Math.floor((h-dh)/2),dw,dh);
   ctx.fillText("Frame "+(i+1)+" | ~"+(t/1000).toFixed(2)+" s",x+10,y+h+20);
  }
  const dataUrl=canvas.toDataURL("image/jpeg",.85);
  const size=Math.ceil((dataUrl.length-"data:image/jpeg;base64,".length)*.75);
  if(!dataUrl.startsWith("data:image/jpeg;base64,")||size<=0||size>2*1024*1024)throw Error("Video kare paketi çok büyük veya okunamadı.");
  return {name:file.name.slice(0,145)+" (video kareleri)",type:"image/jpeg",size,dataUrl,videoFrames:{durationMs,timesMs}};
 }catch(error){
  if(deadline.aborted&&!outer.aborted)throw Error("Video kareleri zamanında hazırlanamadı. Daha kısa veya farklı biçimde video dene.");
  throw error;
 }finally{
  video.pause();video.removeAttribute("src");video.load();URL.revokeObjectURL(url);
  if(canvas){canvas.width=1;canvas.height=1;}
 }
}
