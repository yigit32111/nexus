import "server-only";
import {routeModel,noteUnexpectedFreeCost,noteFreeRateLimit} from "../core/model-router";
import {reserveRequest,reportedCost,hasOwnerChatAccess,reserveOwnerChat} from "../core/budget";
import {writeUsageLog} from "../../utils/supabase/admin";
import {rewriteVisualPrompt,visualPromptInstruction} from "./image-prompt-intelligence";
import type {ImageRequest} from "./openai-image";
/** Optional owner-only enhancement. Failure never changes the requested dimensions,
 * triggers another model call, or disables the original image request. */
export async function enhanceOwnerImagePrompt(request:ImageRequest,userId:string,key:string,outer:AbortSignal):Promise<ImageRequest>{
 const signal=AbortSignal.any([outer,AbortSignal.timeout(4500)]);
 try{
  const route=await routeModel({base:"https://openrouter.ai/api/v1",key,requested:"auto",defaultId:"",query:"Short visual description JSON",images:0,inputTokens:Buffer.byteLength(request.prompt)+Buffer.byteLength(visualPromptInstruction),maxCompletionTokens:384,web:false,freeOnly:true,purpose:"planner"});
  if(signal.aborted||Object.values(route.maxPrice).some(v=>v!==0))return request;
  const owner=await hasOwnerChatAccess(userId);
  if(signal.aborted||!await (owner?reserveOwnerChat(userId,null,0):reserveRequest(userId,"chat",0)))return request;
  if(signal.aborted)return request;
  const result=await rewriteVisualPrompt(request.prompt,route,key,signal);
  const cost=reportedCost(result.usage);
  if(cost!==undefined&&cost>0)await noteUnexpectedFreeCost(route.model.id);
  if(result.status===429)await noteFreeRateLimit(route.model.id,result.rateLimit?.wait,result.rateLimit?.scope);
  if(result.usage)await writeUsageLog({user_id:userId,provider:"OPENROUTER",model:route.model.id,feature:"planner",prompt_tokens:Number.isSafeInteger(result.usage.prompt_tokens)&&result.usage.prompt_tokens>=0?result.usage.prompt_tokens:0,completion_tokens:Number.isSafeInteger(result.usage.completion_tokens)&&result.usage.completion_tokens>=0?result.usage.completion_tokens:0,cost_microusd:cost});
  return outer.aborted?request:{...request,prompt:result.prompt};
 }catch{return request;}
}
