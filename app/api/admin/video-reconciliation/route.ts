import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {accountJson} from "../../../../lib/core/account-http";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {parseVideoReviewSummary} from "../../../../lib/providers/video-review-summary";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const owner=await getCoreAdmin().catch(()=>null);
 if(!owner||!isCoreOwnerId(owner.id))return accountJson({error:"Yetkisiz erişim."},401);
 if(request.signal.aborted)return accountJson({error:"İstek iptal edildi."},499);
 try{
  const {data,error}=await createAdminClient().rpc("nexus_video_reconciliation_summary").abortSignal(AbortSignal.any([request.signal,AbortSignal.timeout(4000)]));
  const summary=!error&&!request.signal.aborted?parseVideoReviewSummary(data):null;
  return summary?accountJson({summary}):accountJson({error:"Video inceleme verisi alınamadı."},503);
 }catch{return accountJson({error:"Video inceleme verisi alınamadı."},503);}
}
