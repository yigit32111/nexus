import {createClient} from "../../../../../utils/supabase/server";
import {createAdminClient} from "../../../../../utils/supabase/admin";
import {accountJson} from "../../../../../lib/core/account-http";
import {FixedWindowRateGate} from "../../../../../lib/core/fixed-window-rate-gate";
import {videoAssetId} from "../../../../../lib/providers/video-assets";
import {publicVideoJobStatus} from "../../../../../lib/providers/video-job-status";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rate=new FixedWindowRateGate(30,60000,1000);
const missing=()=>accountJson({error:"Video işi bulunamadı."},404);
const unavailable=()=>accountJson({error:"Video iş durumu kullanılamıyor."},503);
/** Read only; separately configured status visibility never enables generation. */
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 if(process.env.NEXUS_VIDEO_STATUS_ENABLED!=="true")return missing();
 if(request.signal.aborted)return unavailable();
 const user=await createClient().then(async client=>{const {data,error}=await client.auth.getUser();return error?null:data.user;}).catch(()=>null);
 if(!user||user.is_anonymous===true||request.headers.get("X-Nexus-Video-Account")!==user.id||videoAssetId(user.id)!==user.id)return missing();
 const id=videoAssetId((await params).id);
 if(!id)return missing();
 if(!rate.allow(user.id))return accountJson({error:"Çok fazla istek."},429);
 try{
  if(request.signal.aborted)return unavailable();
  const {data,error}=await createAdminClient().from("nexus_video_jobs").select("user_id,request_id,state,updated_at").eq("user_id",user.id).eq("request_id",id).abortSignal(AbortSignal.any([request.signal,AbortSignal.timeout(4000)])).maybeSingle();
  if(error||request.signal.aborted)return unavailable();
  if(!data)return missing();
  const job=publicVideoJobStatus(user.id,id,data);
  return job?accountJson({job}):missing();
 }catch{return unavailable();}
}
