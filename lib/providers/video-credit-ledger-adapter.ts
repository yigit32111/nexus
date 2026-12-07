import {videoAssetId} from "./video-assets.ts";
import type {VideoSubmitOps} from "./video-submit-pipeline.ts";
type Rpc=(name:string,args:Record<string,unknown>)=>Promise<unknown>;
const uuid=(v:string)=>videoAssetId(v)===v;
const modelPattern=/^[a-zA-Z0-9._-]+\/[a-zA-Z0-9._-]+(?::[a-zA-Z0-9._-]+)?$/;
const terminal=new Set(["active","completed","failed","cancelled","expired"]);
/** Strict service-side RPC argument and response contract. It does not grant
 * spending authorization; callers still need a verified binding quote and full moderation. */
export function createVideoCreditLedgerAdapter(call:Rpc):Pick<VideoSubmitOps,"reserve"|"record"|"unknown">{
 async function checked(name:string,args:Record<string,unknown>){
  const result=await call(name,args);
  // An unexpected RPC response can conceal a committed write. Preserve ambiguity.
  if(result!==true&&result!==false)throw Error("VIDEO_LEDGER_UNAVAILABLE");
  return result;
 }
 return {
  async reserve(owner,id,hash,model,amount){
   if(!uuid(owner)||!uuid(id)||typeof hash!=="string"||!/^[0-9a-f]{64}$/.test(hash)||typeof model!=="string"||model.length>180||!modelPattern.test(model)||!Number.isSafeInteger(amount)||amount<1||amount>5000000)return false;
   return checked("nexus_video_credit_reserve",{p_user:owner,p_request:id,p_hash:hash,p_model:model,p_amount:amount});
  },
  async record(owner,id,provider,state){
   if(!uuid(owner)||!uuid(id)||typeof provider!=="string"||!/^[-a-zA-Z0-9_]{1,180}$/.test(provider)||!terminal.has(state))return false;
   return checked("nexus_video_job_record",{p_user:owner,p_request:id,p_provider:provider,p_state:state});
  },
  async unknown(owner,id){
   if(!uuid(owner)||!uuid(id))return false;
   return checked("nexus_video_job_unknown",{p_user:owner,p_request:id});
  }
 };
}
