import {validSpecialOrigin} from "../../../../lib/providers/special-origin";
import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {checkOpenAIReadiness} from "../../../../lib/providers/openai-readiness";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const gate=new FixedWindowRateGate(3,60000,100);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 const site=req.headers.get("sec-fetch-site");
 if(site&&site!=="same-origin"&&site!=="none")return reply({error:"invalid_origin"},403);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 if(!gate.allow(user.id))return reply({error:"rate_limited"},429);
 return reply({...await checkOpenAIReadiness(process.env.OPENAI_API_KEY),features:{special:process.env.NEXUS_OPENAI_SPECIAL_ENABLED==="true",memory:process.env.NEXUS_MEMORY_ENABLED==="true",image:process.env.NEXUS_IMAGE_ENABLED==="true"}});
}
