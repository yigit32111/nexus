import {createClient} from "../../../../../utils/supabase/server";
import {loadPrivateVideo} from "../../../../../lib/providers/video-storage";
import {videoAssetId} from "../../../../../lib/providers/video-assets";
import {FixedWindowRateGate} from "../../../../../lib/core/fixed-window-rate-gate";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>new Response(null,{status:404,headers});
const rate=new FixedWindowRateGate(10,60000,1000);
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}){
 if(process.env.NEXUS_VIDEO_STORAGE_ENABLED!=="true")return missing();
 const user=await createClient().then(async client=>{const {data,error}=await client.auth.getUser();return error?null:data.user;}).catch(()=>null);
 const id=videoAssetId((await params).id);
 if(!user||user.is_anonymous===true||_request.headers.get("X-Nexus-Video-Account")!==user.id||!id||!rate.allow(user.id))return missing();
 const bytes=await loadPrivateVideo(user.id,id,false);
 if(!bytes)return missing();
 return new Response(Uint8Array.from(bytes),{headers:{...headers,"Content-Type":"video/mp4","Content-Disposition":'inline; filename="nexus-video.mp4"',"Content-Length":String(bytes.length)}});
}
