import {validSpecialOrigin} from "../../../../lib/providers/special-origin";
import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {reserveRequest} from "../../../../lib/core/budget";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {parseSpecialRequest,reservationFor,runSpecial} from "../../../../lib/providers/openai-special";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const gate=new FixedWindowRateGate(3,60000,100);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 const key=process.env.OPENAI_API_KEY?.trim();
 if(process.env.NEXUS_OPENAI_SPECIAL_ENABLED!=="true"||!key)return reply({error:"disabled"},503);
 const body=await readJsonLimited(req,32000,5000);
 if(!body.ok)return reply({error:"invalid_request"},body.status);
 const request=parseSpecialRequest(body.value);
 if(!request)return reply({error:"invalid_request"},400);
 if(req.signal.aborted)return reply({error:"cancelled"},499);
 if(!gate.allow(user.id))return reply({error:"rate_limited"},429);
 try{
  // Atomic existing daily budget gate. Neither owner bypass nor automatic retries.
  if(!await reserveRequest(user.id,"chat",reservationFor(request.kind)))return reply({error:"budget_unavailable"},402);
  if(req.signal.aborted)return reply({error:"cancelled"},499);
  const result=await runSpecial(request,key,req.signal);
  return result.ok?reply(result):reply({error:"provider_unavailable"},result.status);
 }catch{return reply({error:"provider_unavailable"},503);}
}
