import {generateOpenAIImage,editOpenAIImage,readImageResponse,type ImageRequest,type EditRequest} from "./openai-image.ts";
type Config={name:"openai"|"openrouter";key:string};
// Only the authenticated owner routes may opt out; default is fail-closed.
export function ownerImageQuotaDisabled(config:Config|null,env:NodeJS.ProcessEnv=process.env):boolean{
 return config?.name==="openrouter"&&env.NEXUS_OWNER_IMAGE_QUOTA_DISABLED==="true";
}
export const OPENROUTER_GENERATION_RESERVATION=100000;
export const OPENROUTER_IMAGE_MODEL="black-forest-labs/flux.2-pro";
export function imageProviderConfig(env:NodeJS.ProcessEnv=process.env):Config|null{
 if(env.NEXUS_IMAGE_ENABLED!=="true")return null;
 const name=env.NEXUS_IMAGE_PROVIDER??"openai";
 if(name==="openrouter"){
  const key=env.OPENROUTER_API_KEY?.trim()||((env.AI_BASE_URL||"https://openrouter.ai/api/v1").replace(/\/$/,"")==="https://openrouter.ai/api/v1"?env.AI_API_KEY?.trim():undefined);
  return key?{name,key}:null;
 }
 if(name!=="openai"||env.NEXUS_OPENAI_SPECIAL_ENABLED!=="true")return null;
 const key=env.OPENAI_API_KEY?.trim();return key?{name,key}:null;
}
export async function requestProviderImage(request:ImageRequest|EditRequest,config:Config,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(config.name==="openai")return "image" in request?editOpenAIImage(request,config.key,signal,fetcher):generateOpenAIImage(request,config.key,signal,fetcher);
 const aspect_ratio=request.size==="1536x1024"?"3:2":request.size==="1024x1536"?"2:3":"1:1";
 const input_references="image" in request?[{type:"image_url",image_url:{url:"data:"+request.mime+";base64,"+Buffer.from(request.image).toString("base64")}}]:undefined;
 const response=await fetcher("https://openrouter.ai/api/v1/images",{
  method:"POST",headers:{Authorization:"Bearer "+config.key,"Content-Type":"application/json"},cache:"no-store",redirect:"error",
  signal:AbortSignal.any([signal,AbortSignal.timeout(120000)]),
  body:JSON.stringify({model:OPENROUTER_IMAGE_MODEL,prompt:request.prompt,aspect_ratio,n:1,output_format:"jpeg",...(input_references?{input_references}:{})})
 });
 return readImageResponse(response,true);
}
