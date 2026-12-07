import {createClient} from "../../../../utils/supabase/server";
import {accountJson} from "../../../../lib/core/account-http";
import {listPrivateVideos} from "../../../../lib/providers/video-storage";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rate=new FixedWindowRateGate(30,60000,1000);
export async function GET(request:Request){
 if(process.env.NEXUS_VIDEO_STORAGE_ENABLED!=="true")return accountJson({error:"Video arşivi kullanılamıyor."},404);
 const user=await createClient().then(async client=>{const {data,error}=await client.auth.getUser();return error?null:data.user;}).catch(()=>null);
 if(!user||user.is_anonymous===true||request.headers.get("X-Nexus-Video-Account")!==user.id)return accountJson({error:"Yetkisiz erişim."},401);
 if(!rate.allow(user.id))return accountJson({error:"Çok fazla istek."},429);
 const videos=await listPrivateVideos(user.id,false);
 return videos===null?accountJson({error:"Video arşivi kullanılamıyor."},503):accountJson({videos});
}
