import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {reserveRequest} from "../../../../lib/core/budget";
import {FixedWindowRateGate} from "../../../../lib/core/fixed-window-rate-gate";
import {WorkGate,WorkCapacityError} from "../../../../lib/core/work-gate";
import {generateOpenAIImage,parseImageRequest,IMAGE_RESERVATION} from "../../../../lib/providers/openai-image";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const rate=new FixedWindowRateGate(2,60000,100);
const work=new WorkGate(1);
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply=(error:string,status:number)=>Response.json({error},{status,headers});
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply("unauthorized",401);
 if(req.headers.get("origin")!==new URL(process.env.NEXT_PUBLIC_APP_URL||req.url).origin)return reply("invalid_origin",403);
 const key=process.env.OPENAI_API_KEY?.trim();
 if(process.env.NEXUS_IMAGE_ENABLED!=="true"||process.env.NEXUS_OPENAI_SPECIAL_ENABLED!=="true"||!key)return reply("disabled",503);
 const body=await readJsonLimited(req,8192,5000);
 if(!body.ok)return reply("invalid_request",body.status);
 const request=parseImageRequest(body.value);
 if(!request)return reply("invalid_request",400);
 if(req.signal.aborted)return reply("cancelled",499);
 if(!rate.allow(user.id))return reply("rate_limited",429);
 try{
  return await work.run(async()=>{
   if(!await reserveRequest(user.id,"image",IMAGE_RESERVATION))return reply("budget_unavailable",402);
   if(req.signal.aborted)return reply("cancelled",499);
   const result=await generateOpenAIImage(request,key,req.signal);
   if(!result.ok)return reply("provider_unavailable",result.status);
   return new Response(Uint8Array.from(result.bytes),{headers:{...headers,"Content-Type":"image/jpeg","Content-Disposition":'inline; filename="nexus-image.jpg"'}});
  });
 }catch(error){return reply(error instanceof WorkCapacityError?"busy":"provider_unavailable",503);}
}
