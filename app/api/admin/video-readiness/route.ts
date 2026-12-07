import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {accountJson} from "../../../../lib/core/account-http";
import {createAdminClient} from "../../../../utils/supabase/admin";
import {videoReleaseReadiness} from "../../../../lib/providers/video-release-readiness";
import {VIDEO_BUCKET,MAX_VIDEO_ASSET_BYTES} from "../../../../lib/providers/video-assets";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const boundedFetch:typeof fetch=(input,init)=>{
 const signals=[AbortSignal.timeout(4000)];
 if(input instanceof Request)signals.push(input.signal);
 if(init?.signal)signals.push(init.signal);
 return fetch(input,{...init,cache:"no-store",redirect:"error",signal:AbortSignal.any(signals)});
};
export async function GET(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return accountJson({error:"Yetkisiz erişim."},401);
 try{
  const admin=createAdminClient(boundedFetch);
  // No rows, identities, prompt data, balances, or secret values are returned.
  const [bucket,...reads]=await Promise.all([
   admin.storage.getBucket(VIDEO_BUCKET),
   ...["nexus_video_jobs","nexus_video_credit_links","nexus_video_archive_claims","nexus_video_poll_leases","nexus_video_storage_assets","nexus_video_storage_accounts"].map(table=>admin.from(table).select("*",{head:true,count:"exact"}).limit(0))
  ]);
  const config=bucket.data;
  return accountJson(videoReleaseReadiness({storage:!bucket.error&&!!config&&config.public===false&&config.file_size_limit===MAX_VIDEO_ASSET_BYTES&&config.allowed_mime_types?.length===1&&config.allowed_mime_types[0]==="video/mp4",ledger:reads.every(row=>!row.error)}));
 }catch{return accountJson(videoReleaseReadiness({storage:false,ledger:false}));}
}
