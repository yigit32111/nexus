import {validVideoBytes} from "./video-assets.ts";
import {VIDEO_SAFETY_POLICY,type VideoModerator} from "./video-safety.ts";
const ENDPOINT="https://api.sightengine.com/1.0/video/check-workflow-sync.json";
const MAX_REPLY=512*1024;
type Result="block"|"review"|"partial_pass"|"unavailable";
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const credential=(v:unknown):v is string=>typeof v==="string"&&v.length>0&&v.length<=256&&/^[A-Za-z0-9_-]+$/.test(v);
const workflowId=(v:unknown):v is string=>credential(v)&&v.startsWith("wfl_")&&v.length>4;
/** A workflow's accept decision does not prove complete frame/audio coverage. */
export function parseSightengineVideoReview(raw:unknown,workflow:string):Result{
 if(!workflowId(workflow)||!obj(raw)||raw.status!=="success"||!obj(raw.workflow)||raw.workflow.id!==workflow||!obj(raw.request)||typeof raw.request.id!=="string"||!/^req_[A-Za-z0-9_-]+$/.test(raw.request.id)||!obj(raw.summary))return "unavailable";
 const action=raw.summary.action;
 if(action==="reject")return "block";
 if(action==="review")return "review";
 if(action!=="accept"||!obj(raw.data)||!Array.isArray(raw.data.frames)||raw.data.frames.length===0||!raw.data.frames.every(obj))return "unavailable";
 return "partial_pass";
}
async function boundedJson(response:Response,signal:AbortSignal){
 const size=response.headers.get("content-length");
 if(response.status!==200||response.redirected||signal.aborted||!response.body||response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||(size!==null&&(!/^\d+$/.test(size)||Number(size)>MAX_REPLY))){
  void response.body?.cancel().catch(()=>{});return null;
 }
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener("abort",cancel,{once:true});
 let count=0,text="",done=false;
 try{
  while(!signal.aborted){
   const chunk=await reader.read();
   if(signal.aborted)return null;
   if(chunk.done){done=true;break;}
   count+=chunk.value.byteLength;if(count>MAX_REPLY)return null;
   text+=decoder.decode(chunk.value,{stream:true});
  }
  return done&&!signal.aborted?JSON.parse(text+decoder.decode()):null;
 }catch{return null;}
 finally{signal.removeEventListener("abort",cancel);if(!done)cancel();reader.releaseLock();}
}
type Settings={enabled:boolean;apiUser?:string;apiSecret?:string;workflow?:string};
/** Partial rejection-only screening, not a complete moderator. Disabled by default.
 * Caller must independently authorize moderation spending and third-party processing.
 * No route or production scheduler calls this adapter. */
export function createSightengineVideoScreen(settings:Settings,send:typeof fetch=fetch){
 return async(bytes:Uint8Array,parent:AbortSignal):Promise<Result>=>{
  if(settings.enabled!==true||!credential(settings.apiUser)||!credential(settings.apiSecret)||!workflowId(settings.workflow)||!validVideoBytes(bytes)||parent.aborted)return "unavailable";
  const signal=AbortSignal.any([parent,AbortSignal.timeout(20000)]);
  const form=new FormData();
  form.set("api_user",settings.apiUser);form.set("api_secret",settings.apiSecret);form.set("workflow",settings.workflow);
  form.set("media",new Blob([Uint8Array.from(bytes)],{type:"video/mp4"}),"video.mp4");
  try{
   const response=await send(ENDPOINT,{method:"POST",body:form,headers:{Accept:"application/json"},cache:"no-store",redirect:"error",signal});
   const body=await boundedJson(response,signal);
   return signal.aborted?"unavailable":parseSightengineVideoReview(body,settings.workflow);
  }catch{return "unavailable";}
 };
}
/** Sightengine may reject early, but can never independently authorize delivery. */
export function combineSightengineVideoScreen(screen:ReturnType<typeof createSightengineVideoScreen>,complete:VideoModerator|null):VideoModerator|null{
 if(!complete)return null;
 return {
  prompt:(request,signal)=>signal.aborted?Promise.resolve(null):complete.prompt(request,signal),
  async media(bytes,signal){
   if(signal.aborted||!validVideoBytes(bytes))return null;
   const decision=await screen(Uint8Array.from(bytes),signal);
   if(signal.aborted)return null;
   if(decision==="block"||decision==="review")return {policy:VIDEO_SAFETY_POLICY,coverage:"video_and_audio",complete:true,decision:"block"};
   if(decision!=="partial_pass")return null;
   return complete.media(bytes,signal);
  }
 };
}
