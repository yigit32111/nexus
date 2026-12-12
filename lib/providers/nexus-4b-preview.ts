// Server transport for the opt-in owner preview. No automatic fallback or retries.
import {distributedRateConfig} from "../core/distributed-rate-gate.ts";
type Env=Record<string,string|undefined>;
export type PreviewInput={mode:"chat"|"router";message:string};
const routes=new Set(["chat","calculator","web_search","image_generation","knowledge_search"]);
const models={chat:"NEXUS-4B-Beta1",router:"NEXUS-4B-Beta2"} as const;
export function parsePreviewInput(x:unknown):PreviewInput|null{
 if(!x||typeof x!=="object"||Array.isArray(x))return null;
 const v=x as Record<string,unknown>;
 if(Object.keys(v).length!==2||(v.mode!=="chat"&&v.mode!=="router")||typeof v.message!=="string"||!v.message.trim()||v.message.length>1000)return null;
 return {mode:v.mode,message:v.message.trim()};
}
export function previewConfig(env:Env){
 if(env.NEXUS_4B_PREVIEW_ENABLED!=="true"||!distributedRateConfig(env))return null;
 if(env.NEXUS_4B_LOCAL_DEV==="true"){
  const key=env.NEXUS_4B_LOCAL_API_KEY||"";
  if(env.NODE_ENV!=="development"||!/^[a-zA-Z0-9_-]{43}$/.test(key))return null;
  return {kind:"local" as const,key};
 }
 if(env.NEXUS_4B_PREVIEW_BUDGET_APPROVED!=="true")return null;
 const id=env.NEXUS_4B_ENDPOINT_ID||"",key=env.NEXUS_4B_API_KEY||"";
 if(!/^[a-zA-Z0-9_-]{1,80}$/.test(id)||!key||key.length>4096||/\s/.test(key))return null;
 return {kind:"runpod" as const,id,key};
}
async function jsonBounded(r:Response,max:number,signal:AbortSignal):Promise<unknown>{
 if(!r.body)throw Error("empty");
 const reader=r.body.getReader();const decoder=new TextDecoder("utf-8",{fatal:true});
 let size=0,text="",done=false;
 const cancel=()=>{void reader.cancel().catch(()=>{});};
 signal.addEventListener("abort",cancel,{once:true});
 try{
  signal.throwIfAborted();
  while(true){const part=await reader.read();signal.throwIfAborted();
   if(part.done){done=true;break;}size+=part.value.byteLength;if(size>max)throw Error("size");text+=decoder.decode(part.value,{stream:true});
  }
  return JSON.parse(text+decoder.decode());
 }finally{signal.removeEventListener("abort",cancel);if(!done)cancel();reader.releaseLock();}
}
const quotaScript=`
local n=redis.call('GET',KEYS[1])
if n then
 local c=tonumber(n)
 if not c or c<1 or c~=math.floor(c) or redis.call('TTL',KEYS[1])<0 or redis.call('TTL',KEYS[1])>172800 then return -1 end
 if c>=5 then return 0 end
end
if redis.call('EXISTS',KEYS[2])==1 then return 0 end
if n then redis.call('INCR',KEYS[1]) else redis.call('SET',KEYS[1],'1','EX',172800) end
redis.call('SET',KEYS[2],'1','EX',180)
return 1
`;
// Global owner-preview dispatch allowance; counts attempted jobs even if transport fails.
// This is a request cap, NOT a monetary guarantee. No free or paid ledger bypass in ordinary chat.
export async function reservePreview(env:Env,signal:AbortSignal,fetcher:typeof fetch=fetch):Promise<"allowed"|"limited"|"unavailable">{
 const c=distributedRateConfig(env),config=previewConfig(env);if(!c||!config||signal.aborted)return "unavailable";
 const prefix=config.kind==="local"?"nexus:4b-preview:local":"nexus:4b-preview";
 const day=new Date().toISOString().slice(0,10),deadline=AbortSignal.any([signal,AbortSignal.timeout(2000)]);
 try{
  const r=await fetcher(c.url,{method:"POST",headers:{Authorization:"Bearer "+c.token,"Content-Type":"application/json"},body:JSON.stringify(["EVAL",quotaScript,2,prefix+":day:"+day,prefix+":cooldown"]),redirect:"error",cache:"no-store",signal:deadline});
  if(!r.ok){void r.body?.cancel().catch(()=>{});return "unavailable";}
  const d=await jsonBounded(r,1024,deadline) as {result?:unknown};
  if(deadline.aborted||!d||typeof d!=="object"||Array.isArray(d)||Object.keys(d).length!==1)return "unavailable";
  return d.result===1?"allowed":d.result===0?"limited":"unavailable";
 }catch{return "unavailable";}
}
export function parseWorkerResult(raw:unknown,mode:PreviewInput["mode"]){
 if(!raw||typeof raw!=="object")return null;
 const p=raw as {status?:unknown;output?:unknown};
 if(p.status!=="COMPLETED"||!p.output||typeof p.output!=="object"||Array.isArray(p.output))return null;
 const o=p.output as Record<string,unknown>;
 if("error" in o||o.model!==models[mode])return null;
 const latency=o.generation_seconds;
 if(typeof latency!=="number"||!Number.isFinite(latency)||latency<0)return null;
 if(mode==="chat"){
  if(typeof o.answer!=="string"||!o.answer.trim()||o.answer.length>16000)return null;
  return {model:models.chat,answer:o.answer,generationSeconds:latency};
 }
 if(o.valid_json!==true||o.fallback!==false||typeof o.route!=="string"||!routes.has(o.route))return null;
 return {model:models.router,route:o.route,generationSeconds:latency};
}
export async function requestNexus4b(input:PreviewInput,env:Env,signal:AbortSignal,fetcher:typeof fetch=fetch){
 const config=previewConfig(env);
 const validated=parsePreviewInput(input);
 if(!config||!validated||signal.aborted)return null;
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(45000)]);
 try{
  const job={input:{...validated,max_new_tokens:validated.mode==="router"?48:128}};
  const local=config.kind==="local";
  const url=config.kind==="local"?"http://127.0.0.1:8765/v1/inference":"https://api.runpod.ai/v2/"+config.id+"/runsync";
  const body=local?job:{...job,policy:{executionTimeout:60000,ttl:120000}};
  const response=await fetcher(url,{method:"POST",headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},body:JSON.stringify(body),signal:deadline,cache:"no-store",redirect:"error"});
  if(!response.ok){void response.body?.cancel().catch(()=>{});return null;}
  const output=await jsonBounded(response,65536,deadline);
  return parseWorkerResult(local?{status:"COMPLETED",output}:output,validated.mode);
 }catch{return null;}
}
