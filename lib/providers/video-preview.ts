// Browser-only procedural preview, not an AI generation provider.
export const VIDEO_ASPECTS={"16:9":[960,540],"9:16":[540,960],"1:1":[720,720]} as const;
export const VIDEO_DURATIONS=[3,5,8] as const;
export const VIDEO_STYLES=["orbit","waves","grid"] as const;
export type VideoAspect=keyof typeof VIDEO_ASPECTS;
export type VideoDuration=typeof VIDEO_DURATIONS[number];
export type VideoStyle=typeof VIDEO_STYLES[number];
export type VideoPreview={title:string;aspect:VideoAspect;duration:VideoDuration;style:VideoStyle};
export function parseVideoPreview(value:unknown):VideoPreview|null{
 if(!value||typeof value!=="object"||Array.isArray(value))return null;
 const v=value as Record<string,unknown>;
 if(typeof v.title!=="string"||!v.title.trim()||v.title.length>80||typeof v.aspect!=="string"||!Object.hasOwn(VIDEO_ASPECTS,v.aspect)||!VIDEO_DURATIONS.some(n=>n===v.duration)||!VIDEO_STYLES.some(s=>s===v.style))return null;
 return {title:v.title.trim(),aspect:v.aspect as VideoAspect,duration:v.duration as VideoDuration,style:v.style as VideoStyle};
}
export function previewMimeType(supported:(type:string)=>boolean):string|undefined{
 return ["video/webm;codecs=vp9","video/webm;codecs=vp8","video/webm","video/mp4"].find(supported);
}
export function previewExtension(mime:string):"webm"|"mp4"|null{
 return mime.split(";")[0]==="video/webm"?"webm":mime.split(";")[0]==="video/mp4"?"mp4":null;
}
export function drawVideoFrame(ctx:CanvasRenderingContext2D,config:VideoPreview,seconds:number){
 const w=ctx.canvas.width,h=ctx.canvas.height,m=Math.min(w,h),t=Math.max(0,Math.min(1,seconds/config.duration))*Math.PI*2;
 const bg=ctx.createLinearGradient(0,0,w,h);
 bg.addColorStop(0,"#080a10");bg.addColorStop(.55,"#17212f");bg.addColorStop(1,"#080a10");
 ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);
 ctx.save();ctx.translate(w/2,h/2);
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6+t, radius=m*(.12+i*.028);
  ctx.strokeStyle=i%3===0?"rgba(244,206,96,.7)":"rgba(140,173,214,.22)";
  ctx.lineWidth=i%3===0?2:1;ctx.beginPath();
  if(config.style==="orbit")ctx.ellipse(Math.cos(a)*m*.04,Math.sin(a)*m*.04,radius,radius*.65,a/2,0,Math.PI*2);
  else if(config.style==="waves"){for(let j=0;j<=64;j++){const x=(j/64-.5)*w,y=Math.sin(j/64*Math.PI*3+t+i*.45)*m*.10+(i-5.5)*m*.052;if(j===0)ctx.moveTo(x,y);else ctx.lineTo(x,y);}}
  else{ctx.save();ctx.rotate(t*.1+i*.08);ctx.rect(-radius,-radius,radius*2,radius*2);ctx.restore();}
  ctx.stroke();
 }
 ctx.restore();
 const shade=ctx.createLinearGradient(0,h*.4,0,h*.85);shade.addColorStop(0,"rgba(8,10,16,0)");shade.addColorStop(.6,"rgba(8,10,16,.85)");shade.addColorStop(1,"rgba(8,10,16,0)");ctx.fillStyle=shade;ctx.fillRect(0,h*.4,w,h*.45);
 ctx.textAlign="center";ctx.textBaseline="middle";ctx.fillStyle="#f4ce60";ctx.font="600 "+Math.round(m*.035)+"px system-ui,sans-serif";ctx.fillText("N E X U S",w/2,h*.51,w*.84);
 ctx.fillStyle="#fff";ctx.font="600 "+Math.round(m*.07)+"px system-ui,sans-serif";ctx.fillText(config.title,w/2,h*.60,w*.84);
 ctx.fillStyle="#c3c8d1";ctx.font=Math.round(m*.026)+"px system-ui,sans-serif";ctx.fillText("VIDEO STUDIO · YEREL DEMO",w/2,h*.92,w*.88);
}
