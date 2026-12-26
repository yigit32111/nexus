import {fetchUntilHeaders} from "../core/provider-timeout.ts";
import {validProviderBase} from "../core/free-catalog.ts";
type ProviderRoute={model:{id:string;supported:string[]};maxCompletionTokens:number;maxPrice:{prompt:number;completion:number;request:number;image:number}};
type RequestOptions={base:string;key:string;referer:string;route:ProviderRoute;messages:readonly unknown[];temperature:number;stream:boolean;signal:AbortSignal;fastFallback?:boolean;fetcher?:typeof fetch};
export function outputTokenParameter(supported:readonly string[],limit:number){
 return supported.includes("max_tokens")&&!supported.includes("max_completion_tokens")
  ?{max_tokens:limit}:{max_completion_tokens:limit};
}
export function providerCompletionTimeout(maxCompletionTokens:number){
 return maxCompletionTokens>16384?480000:maxCompletionTokens>4096?240000:120000;
}
export function providerHeaderTimeout(maxCompletionTokens:number,stream=true,fastFallback=false){
 // Only the initial short Auto stream has a backup. Never shorten the body deadline.
 if(fastFallback&&stream&&maxCompletionTokens<=8192)return maxCompletionTokens<=4096?10000:15000;
 if(!stream&&maxCompletionTokens>4096)return providerCompletionTimeout(maxCompletionTokens);
 return maxCompletionTokens>16384?120000:maxCompletionTokens>4096?60000:20000;
}
/** Transport only: callers must authenticate and reserve usage before calling. No retries. */
export async function requestProviderCompletion(options:RequestOptions):Promise<Response>{
 const {base,key,referer,route,messages,temperature,stream,signal,fetcher=fetch}=options;
 if(!validProviderBase(base))throw Error("CORE_PROVIDER");
 return fetchUntilHeaders(attemptSignal=>fetcher(base.replace(/\/+$/,"")+"/chat/completions",{
  method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json","HTTP-Referer":referer,"X-Title":"NEXUS"},
  signal:attemptSignal,cache:"no-store",redirect:"error",
  body:JSON.stringify({
   model:route.model.id,messages,...outputTokenParameter(route.model.supported,route.maxCompletionTokens),stream,
   provider:{max_price:route.maxPrice,...(messages.some(m=>{const content=(m as {content?:unknown})?.content;return Array.isArray(content)&&content.some(p=>p?.type==="video_url");})?{allow_fallbacks:false}:{})},usage:{include:true},
   ...(route.model.supported.includes("temperature")?{temperature}:{})
  })
 }),signal,providerHeaderTimeout(route.maxCompletionTokens,stream,options.fastFallback));
}
