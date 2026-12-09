import {openRouterGenerationId} from "./provider-generation-id.ts";
import {knownMicroUsd} from "../core/credit-settlement.ts";

type UnverifiedReason="invalid_identity"|"unavailable"|"not_final"|"mismatch"|"invalid_cost";
export type VerifiedGenerationCost={verified:true;costMicrousd:number}|{verified:false;reason:UnverifiedReason};
const unverified=(reason:UnverifiedReason):VerifiedGenerationCost=>({verified:false,reason});
const record=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==="object"&&!Array.isArray(value);
const validModel=(value:unknown):value is string=>typeof value==="string"&&value.length<=180&&/^[a-z0-9._-]+\/[a-z0-9._:-]+$/i.test(value);
const validIdentity=(id:unknown,model:unknown)=>!!openRouterGenerationId(id)&&validModel(model);
const microUsd=(value:unknown)=>{
 if(typeof value!=="number"||!Number.isFinite(value)||value<0||value>1_000_000)return undefined;
 const amount=Math.ceil(value*1e6);
 return knownMicroUsd(amount)?amount:undefined;
};

/** Conservative evidence only, never an instruction to settle a ledger.
 * Require the trusted stored ID and exact recorded model. Uncertain, cancelled,
 * non-chat and BYOK generations require separate review. No inferred costs.
 */
export function parseGenerationCost(payload:unknown,expectedId:string,expectedModel:string):VerifiedGenerationCost{
 if(!validIdentity(expectedId,expectedModel))return unverified("invalid_identity");
 if(!record(payload)||!record(payload.data))return unverified("unavailable");
 const row=payload.data;
 if(row.id!==expectedId||row.model!==expectedModel)return unverified("mismatch");
 if(row.api_type!=="completions"||row.is_byok!==false||row.cancelled!==false||
    typeof row.finish_reason!=="string"||!["stop","length","tool_calls","content_filter"].includes(row.finish_reason))return unverified("not_final");
 const cost=microUsd(row.total_cost);
 if(cost===undefined||(row.usage!==undefined&&microUsd(row.usage)!==cost))return unverified("invalid_cost");
 return {verified:true,costMicrousd:cost};
}
const MAX_RESPONSE_BYTES=64*1024;
/** Server adapter: use only a server-held key and a previously stored correlation.
 * Fixed origin, no redirect, no prompt/response retrieval, no retries or balance writes.
 */
export async function lookupGenerationCost(expectedId:string,expectedModel:string,key:string,signal?:AbortSignal,fetcher:typeof fetch=fetch):Promise<VerifiedGenerationCost>{
 if(!validIdentity(expectedId,expectedModel))return unverified("invalid_identity");
 if(!key||signal?.aborted)return unverified("unavailable");
 const url=new URL("https://openrouter.ai/api/v1/generation");
 url.searchParams.set("id",expectedId);
 const deadline=AbortSignal.timeout(5000);
 const requestSignal=signal?AbortSignal.any([signal,deadline]):deadline;
 try{
  const response=await fetcher(url,{method:"GET",headers:{Authorization:"Bearer "+key,Accept:"application/json"},redirect:"error",cache:"no-store",signal:requestSignal});
  if(!response.ok||!response.body||requestSignal.aborted){void response.body?.cancel().catch(()=>{});return unverified("unavailable");}
  const reader=response.body.getReader();
  let bytes=0,text="";
  const decoder=new TextDecoder("utf-8",{fatal:true});
  try{
   while(true){
    const part=await reader.read();
    if(requestSignal.aborted)return unverified("unavailable");
    if(part.done)break;
    bytes+=part.value.byteLength;
    if(bytes>MAX_RESPONSE_BYTES)return unverified("unavailable");
    text+=decoder.decode(part.value,{stream:true});
   }
   text+=decoder.decode();
   return parseGenerationCost(JSON.parse(text),expectedId,expectedModel);
  }finally{void reader.cancel().catch(()=>{});reader.releaseLock();}
 }catch{return unverified("unavailable");}
}
