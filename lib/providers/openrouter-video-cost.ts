import {createOpenRouterVideoTransport,readJob} from "./openrouter-video-transport.ts";
const ROOT="https://openrouter.ai/api/v1/generation";
const object=(x:unknown):x is Record<string,unknown>=>!!x&&typeof x==="object"&&!Array.isArray(x);
const idPattern=/^[-a-z0-9_]{1,180}$/i;
/** No rounding or zero fallback. Sub-microUSD costs require ledger review. */
export function exactVideoMicrousd(value:unknown):number|null{
 if(typeof value!=="number"||!Number.isFinite(value)||value<0)return null;
 const n=Math.round(value*1000000);
 return Number.isSafeInteger(n)&&n/1000000===value?n:null;
}
export function videoCostEvidence(jobId:string,job:unknown,generation:unknown){
 if(!idPattern.test(jobId)||!object(job)||job.id!==jobId||job.status!=="completed"||typeof job.generation_id!=="string"||!idPattern.test(job.generation_id)||!object(job.usage)||job.usage.is_byok===true)return null;
 if(!object(generation)||!object(generation.data)||generation.data.id!==job.generation_id||generation.data.is_byok!==false)return null;
 const cost=exactVideoMicrousd(job.usage.cost),total=exactVideoMicrousd(generation.data.total_cost);
 return cost!==null&&total===cost?{providerId:jobId,finalVerified:true as const,actualMicrousd:cost}:null;
}
/** Read-only verification. Caller must derive jobId from the owned durable job record.
 * Both authoritative records must agree. No price guarantee or paid dispatch. */
export function createOpenRouterVideoCostReader(key:string,send:typeof fetch=fetch){
 const transport=createOpenRouterVideoTransport(key,send);
 return async(jobId:string,parent:AbortSignal)=>{
  if(!idPattern.test(jobId)||parent.aborted)return null;
  const signal=AbortSignal.any([parent,AbortSignal.timeout(15000)]);
  try{
   const reply=await transport.poll(jobId,signal);
   const job=reply.body;
   if(reply.status!==200||signal.aborted||!object(job)||job.id!==jobId||job.status!=="completed"||typeof job.generation_id!=="string"||!idPattern.test(job.generation_id)||!object(job.usage)||exactVideoMicrousd(job.usage.cost)===null||job.usage.is_byok===true)return null;
   const response=await send(ROOT+"?id="+encodeURIComponent(job.generation_id),{method:"GET",headers:{Authorization:"Bearer "+key,Accept:"application/json"},cache:"no-store",redirect:"error",signal});
   if(response.redirected||signal.aborted){void response.body?.cancel().catch(()=>{});return null;}
   const record=await readJob(response,200,signal);
   return record.status===200&&!signal.aborted?videoCostEvidence(jobId,job,record.body):null;
  }catch{return null;}
 };
}
