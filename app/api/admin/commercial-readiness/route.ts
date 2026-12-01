import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {commercialReadiness} from "../../../../lib/billing/commercial-readiness-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function GET(){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 try{return reply(await commercialReadiness(user.id));}catch{return reply({error:"readiness_unavailable"},503);}
}
