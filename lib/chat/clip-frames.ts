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
function untilEvent(media:HTMLVideoElement,event:string,signal:AbortSignal,start?:()=>void):Promise<void>{
 return new Promise((resolve,reject)=>{
  const finish=(error?:unknown)=>{media.removeEventListener(event,done);media.removeEventListener("error",failed);signal.removeEventListener("abort",cancel);error?reject(error):resolve();};
  const done=()=>finish(),failed=()=>finish(Error("clip_decode")),cancel=()=>finish(signal.reason??Error("clip_timeout"));
  if(signal.aborted){cancel();return;}
  media.addEventListener(event,done,{once:true});media.addEventListener("error",failed,{once:true});signal.addEventListener("abort",cancel,{once:true});
  try{start?.();}catch(e){finish(e);}
 });
}
export async function extractClipSheet(file:File):Promise<{name:string;type:string;size:number;dataUrl:string}>{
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
  ctx.fillText("VIDEO FRAME SAMPLES — 4 stills, no audio — "+media.duration.toFixed(2)+"s",16,28);
  const w=620,h=340,scale=Math.min(w/media.videoWidth,h/media.videoHeight);
  const dw=media.videoWidth*scale,dh=media.videoHeight*scale;
  for(let i=0;i<times.length;i++){
   signal.throwIfAborted();
   const time=times[i];
   if(Math.abs(media.currentTime-time)>0.0001)await untilEvent(media,"seeked",signal,()=>{media.currentTime=time;});
   if(media.readyState<2)throw Error("clip_frame");
   const x=10+(i%2)*640,y=42+Math.floor(i/2)*375;
   ctx.drawImage(media,x+(w-dw)/2,y+(h-dh)/2,dw,dh);
   ctx.fillStyle="#fff";ctx.fillText("Frame "+(i+1)+" | "+media.currentTime.toFixed(2)+"s",x+8,y+h+23);
  }
  signal.throwIfAborted();
  const dataUrl=canvas.toDataURL("image/jpeg",0.8);
  if(!dataUrl.startsWith("data:image/jpeg;base64,")||dataUrl.length>1400000)throw Error("clip_sheet_size");
  const base64=dataUrl.slice(dataUrl.indexOf(",")+1);
  const size=Math.floor(base64.length*3/4)-(base64.endsWith("==")?2:base64.endsWith("=")?1:0);
  const name=file.name.replace(/[\u0000-\u001f\u007f]/g,"").slice(0,140)+" [4 video karesi].jpg";
  return {name,type:"image/jpeg",size,dataUrl};
 }finally{media.pause();media.removeAttribute("src");media.load();URL.revokeObjectURL(url);}
}
