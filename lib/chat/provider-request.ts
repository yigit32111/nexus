import {fetchUntilHeaders} from "../core/provider-timeout.ts";
import {validProviderBase} from "../core/free-catalog.ts";
type ProviderRoute={model:{id:string;supported:string[]};maxCompletionTokens:number;maxPrice:{prompt:number;completion:number;request:number;image:number}};
type RequestOptions={base:string;key:string;referer:string;route:ProviderRoute;messages:readonly unknown[];temperature:number;stream:boolean;signal:AbortSignal;fetcher?:typeof fetch};
export function providerHeaderTimeout(maxCompletionTokens:number){
 return maxCompletionTokens>4096?60000:20000;
}
/** Transport only: callers must authenticate and reserve usage before calling. No retries. */
export async function requestProviderCompletion(options:RequestOptions):Promise<Response>{
 const {base,key,referer,route,messages,temperature,stream,signal,fetcher=fetch}=options;
 if(!validProviderBase(base))throw Error("CORE_PROVIDER");
 return fetchUntilHeaders(attemptSignal=>fetcher(base.replace(/\/+$/,"")+"/chat/completions",{
  method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json","HTTP-Referer":referer,"X-Title":"NEXUS"},
  signal:attemptSignal,cache:"no-store",redirect:"error",
  body:JSON.stringify({
   model:route.model.id,messages,max_completion_tokens:route.maxCompletionTokens,stream,modalities:["text"],
   provider:{max_price:route.maxPrice},usage:{include:true},
   ...(route.model.supported.includes("temperature")?{temperature}:{})
  })
 }),signal,providerHeaderTimeout(route.maxCompletionTokens));
}
