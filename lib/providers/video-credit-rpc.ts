import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import type {VideoSubmitOps} from "./video-submit-pipeline";
/** Service-only RPC wiring. This does not authenticate a user or authorize a quote.
 * Use only from the internal pipeline after a verified account has been established. */
export function videoCreditRpcOps():Pick<VideoSubmitOps,"reserve"|"record"|"unknown">{
 const admin=createAdminClient();
 const call=async(name:string,args:Record<string,unknown>)=>{
  const {data,error}=await admin.rpc(name,args).abortSignal(AbortSignal.timeout(5000));
  if(error)throw Error("VIDEO_LEDGER_UNAVAILABLE");
  return data===true;
 };
 return {
  reserve:(owner,id,hash,model,amount)=>call("nexus_video_credit_reserve",{p_user:owner,p_request:id,p_hash:hash,p_model:model,p_amount:amount}),
  record:(owner,id,provider,state)=>call("nexus_video_job_record",{p_user:owner,p_request:id,p_provider:provider,p_state:state}),
  unknown:(owner,id)=>call("nexus_video_job_unknown",{p_user:owner,p_request:id})
 };
}
