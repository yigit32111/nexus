import {recordImageDispatch,imageDispatchReason} from "../../../../lib/providers/image-dispatch-telemetry";
import {enhanceOwnerImagePrompt} from "../../../../lib/providers/image-prompt-server";
import {matchesImageAccount} from "../../../../lib/providers/image-assets";
import {generateWithPersistence} from "../../../../lib/providers/image-persistence-flow";
import {imagePersistenceOps} from "../../../../lib/providers/image-storage";
import {validSpecialOrigin} from "../../../../lib/providers/special-origin";
import {writeUsageLog} from "../../../../utils/supabase/admin";
import {imageUsageRow} from "../../../../lib/providers/image-usage";
import {IMAGE_MODEL} from "../../../../lib/providers/openai-image";
import {OPENROUTER_IMAGE_MODEL} from "../../../../lib/providers/image-provider";
import {imageProviderError,imageException} from "../../../../lib/providers/image-errors";
import {getCoreAdmin,isCoreOwnerId} from "../../../../lib/core/permissions";
import {readJsonLimited} from "../../../../lib/core/request-guard";
import {reserveRequest} from "../../../../lib/core/budget";
import {imageGates} from "../../../../lib/providers/image-gates";
import {WorkCapacityError} from "../../../../lib/core/work-gate";
import {ownerImageQuotaDisabled,imageProviderConfig,requestProviderImage,OPENROUTER_GENERATION_RESERVATION} from "../../../../lib/providers/image-provider";
import {parseImageRequest,IMAGE_RESERVATION} from "../../../../lib/providers/openai-image";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const {rate,work}=imageGates;
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const reply=(error:string,status:number)=>{
 recordImageDispatch(status>=500?"failed":"blocked",imageDispatchReason(error));
 return Response.json({error},{status,headers:{...headers,"X-Nexus-Tool-Intent":"image","X-Nexus-Tool-Dispatch":status>=500?"failed":"blocked","X-Nexus-Image-Dispatch-Reason":imageDispatchReason(error)}});
};
export async function POST(req:Request){
 const user=await getCoreAdmin().catch(()=>null);
 if(!user||!isCoreOwnerId(user.id))return reply("unauthorized",401);
 if(!validSpecialOrigin(req,{NEXT_PUBLIC_APP_URL:process.env.NEXT_PUBLIC_APP_URL,RENDER_EXTERNAL_URL:process.env.RENDER_EXTERNAL_URL}))return reply("invalid_origin",403);
 const persist=req.headers.get("X-Nexus-Persist-Image")==="true";
 if(persist&&!matchesImageAccount(user.id,req.headers.get("X-Nexus-Image-Account")))return reply("account_changed",409);
 const provider=imageProviderConfig();
 if(!provider)return reply("disabled",503);
 const body=await readJsonLimited(req,8192,5000);
 if(!body.ok)return reply("invalid_request",body.status);
 const request=parseImageRequest(body.value);
 if(!request)return reply("invalid_request",400);
 if(req.signal.aborted)return reply("cancelled",499);
 if(!rate.allow(user.id))return reply("rate_limited",429);
 try{
  return await work.run(async()=>{
   if(!ownerImageQuotaDisabled(provider)&&!await reserveRequest(user.id,"image",provider.name==="openrouter"?OPENROUTER_GENERATION_RESERVATION:IMAGE_RESERVATION))return reply("budget_unavailable",402);
   if(req.signal.aborted)return reply("cancelled",499);
   const ops=process.env.NEXUS_IMAGE_STORAGE_WRITE_ENABLED==="true"&&persist?imagePersistenceOps(user.id):undefined;
   const persistence=await generateWithPersistence(ops?crypto.randomUUID():undefined,ops,async()=>{
    const operationId=crypto.randomUUID();
    const prepared=provider.name==="openrouter"&&process.env.NEXUS_IMAGE_PROMPT_INTELLIGENCE==="true"?await enhanceOwnerImagePrompt(request,user.id,provider.key,req.signal):request;
    req.signal.throwIfAborted();
    const result=await requestProviderImage(prepared,provider,req.signal).catch(async error=>{
     await writeUsageLog(imageUsageRow(user.id,provider.name,provider.name==="openrouter"?OPENROUTER_IMAGE_MODEL:IMAGE_MODEL,"image",undefined,operationId));
     throw error;
    });
    await writeUsageLog(imageUsageRow(user.id,provider.name,provider.name==="openrouter"?OPENROUTER_IMAGE_MODEL:IMAGE_MODEL,"image",result.costMicrousd,operationId));
    return result;
   },req.signal);
   const {result,assetId,storage}=persistence;
   if(!result.ok)return reply(result.code??imageProviderError(result.status),result.status);
   recordImageDispatch("success",assetId?"persisted":"session_preview");
   return new Response(Uint8Array.from(result.bytes),{headers:{...headers,"X-Nexus-Image-Storage":storage,"X-Nexus-Tool-Intent":"image","X-Nexus-Tool-Dispatch":"success","X-Nexus-Image-Dispatch-Reason":assetId?"persisted":"session_preview",...(assetId?{"X-Nexus-Image-Asset":assetId}:{}),"Content-Type":"image/jpeg","Content-Disposition":'inline; filename="nexus-image.jpg"'}});
  });
 }catch(error){if(error instanceof WorkCapacityError)return reply("busy",503);const failure=imageException(error,req.signal.aborted);return reply(failure.code,failure.status);}
}
