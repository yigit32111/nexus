import "server-only";
import {createAdminClient} from "../../utils/supabase/admin";
import {videoAssetId} from "./video-assets";
import type {VideoPollOps} from "./video-poll-worker";
/** Internal service adapter only; no scheduled or user-callable execution. */
export function videoPollRpcOps():Pick<VideoPollOps,"claim"|"finish">{
 const admin=createAdminClient();
 const call=async(name:string,args:Record<string,unknown>)=>{
  const {data,error}=await admin.rpc(name,args).abortSignal(AbortSignal.timeout(4500));
  if(error)throw Error("VIDEO_POLL_DB");
  return data;
 };
 return {
  async claim(owner,id){
   if(videoAssetId(owner)!==owner||videoAssetId(id)!==id)throw Error("VIDEO_POLL_SCOPE");
   const result=await call("nexus_video_poll_claim",{p_user:owner,p_request:id});
   if(result===null)return null;
   if(typeof result!=="string"||videoAssetId(result)!==result)throw Error("VIDEO_POLL_TOKEN");
   return result;
  },
  async finish(owner,id,token,outcome){
   if(videoAssetId(owner)!==owner||videoAssetId(id)!==id||videoAssetId(token)!==token)return false;
   return await call("nexus_video_poll_finish",{p_user:owner,p_request:id,p_token:token,p_outcome:outcome})===true;
  }
 };
}

/** Only the internal worker may discover candidate identities. Atomic claim remains mandatory. */
export async function listVideoPollCandidates(limit:number,parent:AbortSignal):Promise<unknown>{
 if(!Number.isSafeInteger(limit)||limit<1||limit>2||parent.aborted)throw Error("VIDEO_POLL_SCOPE");
 const {data,error}=await createAdminClient().rpc("nexus_video_poll_candidates",{p_limit:limit}).abortSignal(AbortSignal.any([parent,AbortSignal.timeout(4000)]));
 if(error||parent.aborted)throw Error("VIDEO_POLL_DB");
 return data;
}
