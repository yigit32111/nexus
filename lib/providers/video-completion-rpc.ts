import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {storeGeneratedVideo} from "./video-storage";
import {ownedStoredVideo} from "./video-assets";
import type {VideoCompletionOps} from "./video-completion-pipeline";
/** A verified, independent final-cost source must be supplied separately. */
export function videoCompletionRpcOps():Omit<VideoCompletionOps,"cost">{
 const admin=createAdminClient();
 const timeout=()=>AbortSignal.timeout(5000);
 const rpc=async(name:string,args:Record<string,unknown>)=>{
  const {data,error}=await admin.rpc(name,args).abortSignal(timeout());
  if(error)throw Error("VIDEO_COMPLETION_DB");
  return data;
 };
 return {
  load:async(owner,id)=>{
   const [job,credit,claim]=await Promise.all([
    admin.from("nexus_video_jobs").select("user_id,request_id,provider_job_id,state").eq("user_id",owner).eq("request_id",id).abortSignal(timeout()).maybeSingle(),
    admin.from("nexus_video_credit_links").select("reserved_microusd").eq("user_id",owner).eq("request_id",id).abortSignal(timeout()).maybeSingle(),
    admin.from("nexus_video_archive_claims").select("asset_id").eq("user_id",owner).eq("request_id",id).abortSignal(timeout()).maybeSingle()
   ]);
   if(job.error||credit.error||claim.error)throw Error("VIDEO_COMPLETION_DB");
   if(!job.data||!credit.data)return null;
   let archive: {id:string;stored:boolean}|undefined;
   if(claim.data){
    const asset=claim.data.asset_id;
    const {data,error}=await admin.from("nexus_video_storage_assets").select("id,user_id,bytes,state").eq("user_id",owner).eq("id",asset).abortSignal(timeout()).maybeSingle();
    if(error)throw Error("VIDEO_COMPLETION_DB");
    archive={id:asset,stored:ownedStoredVideo(owner,asset,data)};
   }
   return {owner:job.data.user_id,requestId:job.data.request_id,providerId:job.data.provider_job_id,state:job.data.state,reservedMicrousd:credit.data.reserved_microusd,archive};
  },
  record:async(owner,id,provider,state)=>await rpc("nexus_video_job_record",{p_user:owner,p_request:id,p_provider:provider,p_state:state})===true,
  settle:async(owner,id,provider,actual)=>await rpc("nexus_video_credit_settle",{p_user:owner,p_request:id,p_provider:provider,p_actual:actual})===true,
  claimArchive:async(owner,id)=>{
   const result=await rpc("nexus_video_archive_claim",{p_user:owner,p_request:id});
   return typeof result==="string"?result:null;
  },
  persist:(owner,id,bytes)=>storeGeneratedVideo(owner,id,bytes,false)
 };
}
