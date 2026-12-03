import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {validSpecialOrigin} from "../../../../lib/providers/special-origin";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {WorkGate} from "../../../../lib/core/work-gate";
import {probeImageLifecycle} from "../../../../lib/providers/image-lifecycle-probe-server";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rate=new FixedWindowRateGate(1,300000,10),work=new WorkGate(1);
const reply=(body:unknown,status=200)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply({error:"unauthorized"},401);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply({error:"invalid_origin"},403);
 if(req.signal.aborted)return reply({error:"cancelled"},499);
 if(!rate.allow(user.id))return reply({error:"rate_limited"},429);
 try{return await work.run(async()=>reply(await probeImageLifecycle(user.id)));}
 catch{return reply({error:"lifecycle_unavailable"},503);}
}
