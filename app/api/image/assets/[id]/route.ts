import {getCoreAdmin,isCoreOwnerId} from "../../../../../lib/core/permissions";
import {imageAssetId,imageStorageEnabled} from "../../../../../lib/providers/image-assets";
import {loadGeneratedImage} from "../../../../../lib/providers/image-storage";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","Cross-Origin-Resource-Policy":"same-origin"};
const missing=()=>new Response(null,{status:404,headers});
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 if(!imageStorageEnabled(process.env))return missing();
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return missing();
 const id=imageAssetId((await params).id);
 if(!id)return missing();
 const bytes=await loadGeneratedImage(user.id,id);
 if(!bytes)return missing();
 return new Response(Uint8Array.from(bytes),{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":'inline; filename="nexus-image.jpg"'}});
}
