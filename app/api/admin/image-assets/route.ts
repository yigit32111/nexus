import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {validSpecialOrigin} from "../../../../lib/providers/special-origin";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {WorkGate} from "../../../../lib/core/work-gate";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {parseImageDeleteRequest} from "../../../../lib/providers/image-delete-flow";
import {imageDeletionEnabled} from "../../../../lib/providers/image-management";
import {ownerImageInventory,removeOwnerImage} from "../../../../lib/providers/image-management-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const readRate=new FixedWindowRateGate(12,60000,10),writeRate=new FixedWindowRateGate(2,60000,10),work=new WorkGate(1);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function GET(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 if(!readRate.allow(user.id))return reply({error:"rate_limited"},429);
 try{
  const assets=await ownerImageInventory(user.id);
  return assets===null?reply({error:"inventory_unavailable"},503):reply({assets,deleteEnabled:imageDeletionEnabled(process.env)});
 }catch{return reply({error:"inventory_unavailable"},503);}
}
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 if(!imageDeletionEnabled(process.env))return reply({error:"disabled"},503);
 const body=await readJsonLimited(req,2048,5000);
 if(!body.ok)return reply({error:"invalid_request"},body.status);
 const id=parseImageDeleteRequest(body.value);
 if(!id||req.signal.aborted)return reply({error:"invalid_request"},400);
 if(!writeRate.allow(user.id))return reply({error:"rate_limited"},429);
 try{return await work.run(async()=>{
  const result=await removeOwnerImage(user.id,id);
  return reply({result},result==="deleted"?200:result==="denied"?409:503);
 });}catch{return reply({error:"deletion_unavailable"},503);}
}
