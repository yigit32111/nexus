import {boundedText} from "../core/chat-web-research.ts";
import {providerRateScope,retryAfterSeconds,canRetryFreeModel} from "../core/chat-profiles.ts";
type RateScope="account"|"model"|"unknown";
export type ProviderRateLimit={wait:string|undefined;scope:RateScope};
type RejectionOptions={paid:boolean;model:string;noteRateLimit:(model:string,wait:string|undefined,scope:RateScope)=>void;rateLimit?:ProviderRateLimit;alreadyNoted?:boolean};
/** Read a rejected body exactly once; do not leak provider payloads or wait
 * indefinitely for a stalled upstream error body. Unknown scope is fail-closed. */
export async function inspectProviderRateLimit(response:Response,signal?:AbortSignal):Promise<ProviderRateLimit>{
 const wait=retryAfterSeconds(response.headers.get("retry-after"));
 const deadline=AbortSignal.timeout(1500);
 const readSignal=signal?AbortSignal.any([signal,deadline]):deadline;
 const raw=await boundedText(new Response(response.body,{status:200}),32768,false,readSignal).catch(()=>"");
 let scope:RateScope="unknown";
 try{scope=providerRateScope(JSON.parse(raw))}catch{}
 return {wait,scope};
}
/** These statuses also cover malformed user requests. Require endpoint or
 * parameter evidence before attributing the rejection to the selected model. */
export async function incompatibleEndpoint(response:Response,signal:AbortSignal){
 if(![400,404,422].includes(response.status))return false;
 const deadline=AbortSignal.any([signal,AbortSignal.timeout(1500)]);
 const raw=await boundedText(new Response(response.body),32768,false,deadline).catch(()=>"");
 try{
  const message=JSON.parse(raw)?.error?.message;
  return typeof message==="string"&&/no (?:available )?endpoints? (?:found|available)|(?:unsupported|unrecognized) (?:api )?parameter|(?:parameter|model) [^.\n]{0,100}(?:not supported|unsupported)|does not support (?:the )?(?:parameter|temperature|response_format|max_tokens|max_completion_tokens)/i.test(message);
 }catch{return false;}
}
export function canRetryAutoRejection(status:number,rateLimit:ProviderRateLimit|undefined,access:{paid:boolean;automatic:boolean;comparison:boolean;aborted:boolean},incompatible=false){
 return !access.paid&&access.automatic&&!access.comparison&&!access.aborted&&
  (canRetryFreeModel(status)||incompatible||(status===429&&rateLimit?.scope==="model"));
}
/** Handles rejected upstream responses without forwarding provider error bodies. Billing remains with the caller. */
export async function providerRejection(response:Response,options:RejectionOptions):Promise<{body:{error:string;code:"provider_rate_limited"|"provider_capacity"|"provider_unavailable"};status:number;headers:Record<string,string>}>{
 const headers:Record<string,string>={"Cache-Control":"no-store"};
 if(response.status===429){
  const {wait,scope}=options.rateLimit??await inspectProviderRateLimit(response);
  if(!options.paid&&!options.alreadyNoted)await options.noteRateLimit(options.model,wait,scope);
  const detail=scope==="account"?"OpenRouter hesabının ortak kullanım kotasına ulaşıldı.":scope==="model"?"Seçili model sağlayıcısı geçici olarak yoğun.":"AI sağlayıcısının kullanım sınırına ulaşıldı; sınırın kapsamı doğrulanamadı.";
  if(wait)headers["Retry-After"]=wait;
  return {body:{code:"provider_rate_limited",error:detail+(wait?" "+wait+" saniye sonra tekrar dene.":" Daha sonra tekrar dene.")+(!options.paid?" Auto ücretli modele geçmez.":"")},status:429,headers};
 }
 void response.body?.cancel().catch(()=>{});
 const error=response.status===401?"AI sağlayıcısına bağlanılamadı.":response.status===402?"AI sağlayıcısının hesap bakiyesi veya kullanım sınırı nedeniyle istek tamamlanamadı.":`AI sağlayıcı hatası (${response.status}).`;
 return {body:{error,code:response.status===402?"provider_capacity":"provider_unavailable"},status:502,headers};
}
