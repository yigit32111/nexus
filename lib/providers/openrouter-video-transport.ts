import type {VideoJobTransport} from "./video-job-flow.ts";
const ROOT="https://openrouter.ai/api/v1/videos";
const MAX_JSON=64*1024;
const validId=(id:string)=>typeof id==="string"&&/^[-a-z0-9_]{1,180}$/i.test(id);
function fail():never{throw Error("VIDEO_TRANSPORT");}
export async function readJob(response:Response,expected:number,signal:AbortSignal){
 if(response.status!==expected){void response.body?.cancel().catch(()=>{});return {status:response.status,body:null};}
 const length=response.headers.get("content-length");
 if(!response.body||response.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json"||(length!==null&&(!/^\d+$/.test(length)||Number(length)>MAX_JSON))){
  void response.body?.cancel().catch(()=>{});return fail();
 }
 const reader=response.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let total=0,raw="",done=false;
 const abort=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener("abort",abort,{once:true});
 try{
  while(!signal.aborted){
   const chunk=await reader.read();
   if(signal.aborted)return fail();
   if(chunk.done){done=true;break;}
   total+=chunk.value.byteLength;if(total>MAX_JSON)return fail();
   raw+=decoder.decode(chunk.value,{stream:true});
  }
  if(signal.aborted||!done)return fail();
  const parsed:unknown=JSON.parse(raw+decoder.decode());
  return {status:response.status,body:parsed};
 }catch{return fail();}
 finally{signal.removeEventListener("abort",abort);if(!done)void reader.cancel().catch(()=>{});reader.releaseLock();}
}
/** Server-side adapter only. No route invokes it. The caller must enforce
 * authorization, moderation, idempotency and reserved funds before submission.
 * The caller must also verify durable job ownership before poll/content. */
export function createOpenRouterVideoTransport(key:string,send:typeof fetch=fetch):VideoJobTransport{
 if(typeof key!=="string"||!key.trim()||key.length>1024||/[\s\x00-\x1f\x7f]/.test(key))return fail();
 const headers={Authorization:"Bearer "+key};
 async function request(url:string,init:RequestInit,outer:AbortSignal,timeout:number){
  if(outer.aborted)return fail();
  const signal=AbortSignal.any([outer,AbortSignal.timeout(timeout)]);
  try{
   const response=await send(url,{...init,redirect:"error",cache:"no-store",signal});
   if(signal.aborted||response.redirected){void response.body?.cancel().catch(()=>{});return fail();}
   return {response,signal};
  }catch{return fail();}
 }
 function path(id:string){if(!validId(id))return fail();return ROOT+"/"+encodeURIComponent(id);}
 return {
  async submit(input,outer){
   // Whitelist text-to-video fields; do not forward callbacks or provider URLs.
   const {model,prompt,duration,aspect_ratio,resolution,generate_audio}=input;
   const {response,signal}=await request(ROOT,{method:"POST",headers:{...headers,Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify({model,prompt,duration,aspect_ratio,resolution,generate_audio})},outer,15000);
   return readJob(response,202,signal);
  },
  async poll(id,outer){
   const {response,signal}=await request(path(id),{method:"GET",headers:{...headers,Accept:"application/json"}},outer,10000);
   return readJob(response,200,signal);
  },
  async content(id,outer){
   const {response}=await request(path(id)+"/content?index=0",{method:"GET",headers:{...headers,Accept:"video/mp4"}},outer,60000);
   return response;
  }
 };
}
