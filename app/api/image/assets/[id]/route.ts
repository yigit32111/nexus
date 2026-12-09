import {isCoreOwnerId} from "../../../../../lib/core/permissions";
import {createClient} from "../../../../../utils/supabase/server";
import {FixedWindowRateGate} from "../../../../../lib/core/fixed-window-rate-gate";
import {imageAssetId,imageStorageEnabled,imageHistoryAccessAllowed} from "../../../../../lib/providers/image-assets";
import {loadGeneratedImage} from "../../../../../lib/providers/image-storage";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>new Response(null,{status:404,headers});
const readRate=new FixedWindowRateGate(60,60000,1000);
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 if(!imageStorageEnabled(process.env))return missing();
 const user=await createClient().then(async client=>{
  const {data,error}=await client.auth.getUser();
  return error?null:data.user;
 }).catch(()=>null);
 if(!user||!imageHistoryAccessAllowed(process.env,user.id,isCoreOwnerId(user.id),user.is_anonymous===true))return missing();
 const id=imageAssetId((await params).id);
 if(!id||!readRate.allow(user.id))return missing();
 const bytes=await loadGeneratedImage(user.id,id,user.is_anonymous===true);
 if(!bytes)return missing();
 return new Response(Uint8Array.from(bytes),{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":'inline; filename="nexus-image.jpg"'}});
}
