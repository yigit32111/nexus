import {buildVideoRequest,type VideoModel} from "./video-catalog.ts";
import {validVideoBytes} from "./video-assets.ts";
type VideoRequest=NonNullable<ReturnType<typeof buildVideoRequest>>;
type Verdict="allowed"|"blocked"|"unavailable";
export const VIDEO_SAFETY_POLICY="nexus-video-safety-v1";
export type VideoModerator={
 prompt:(input:Readonly<VideoRequest>,signal:AbortSignal)=>Promise<unknown>;
 media:(bytes:Uint8Array,signal:AbortSignal)=>Promise<unknown>;
};
function verdict(value:unknown,coverage:string):Verdict{
 if(!value||typeof value!=="object"||Array.isArray(value))return "unavailable";
 const v=value as Record<string,unknown>;
 if(v.policy!==VIDEO_SAFETY_POLICY||v.coverage!==coverage||v.complete!==true)return "unavailable";
 return v.decision==="allow"?"allowed":v.decision==="block"?"blocked":"unavailable";
}
async function screen(check:(signal:AbortSignal)=>Promise<unknown>,coverage:string,parent:AbortSignal,timeoutMs:number):Promise<Verdict>{
 if(parent.aborted||!Number.isSafeInteger(timeoutMs)||timeoutMs<=0||timeoutMs>30000)return "unavailable";
 const controller=new AbortController();
 let resolveAbort:()=>void=()=>{};
 const aborted=new Promise<null>(resolve=>{resolveAbort=()=>resolve(null);});
 const abort=()=>{controller.abort();resolveAbort();};
 const timer=setTimeout(abort,timeoutMs);
 parent.addEventListener("abort",abort,{once:true});
 try{
  if(parent.aborted){abort();return "unavailable";}
  const result=await Promise.race([Promise.resolve().then(()=>check(controller.signal)),aborted]);
  return controller.signal.aborted?"unavailable":verdict(result,coverage);
 }catch{return "unavailable";}
 finally{clearTimeout(timer);parent.removeEventListener("abort",abort);}
}
/** Trusted server-side moderation adapter only; client verdicts are never consulted.
 * Call before quote/reservation or provider submission. No moderation provider is configured here. */
export async function screenVideoRequest(input:unknown,models:readonly VideoModel[],moderator:VideoModerator|null,signal:AbortSignal,timeoutMs=5000){
 const request=buildVideoRequest(input,models);
 if(!request)return {status:"invalid"} as const;
 if(!moderator)return {status:"unavailable"} as const;
 const checked=Object.freeze({...request});
 const status=await screen(s=>moderator.prompt(checked,s),"prompt",signal,timeoutMs);
 return status==="allowed"?{status,request:checked} as const:{status} as const;
}
/** Before private persistence or delivery, require full decoded visual and audio coverage.
 * An MP4 signature is only a size/format precheck, not content moderation. */
export async function screenVideoOutput(bytes:Uint8Array,moderator:VideoModerator|null,signal:AbortSignal,timeoutMs=30000):Promise<Verdict>{
 if(!moderator||!validVideoBytes(bytes)||signal.aborted)return "unavailable";
 // Isolate the screened snapshot from caller mutations; the callback gets a separate copy.
 const snapshot=Uint8Array.from(bytes);
 const status=await screen(s=>moderator.media(snapshot,s),"video_and_audio",signal,timeoutMs);
 return status==="allowed"&&bytes.length===snapshot.length&&bytes.every((v,i)=>v===snapshot[i])?"allowed":status==="blocked"?"blocked":"unavailable";
}
