import {boundedText} from "../core/chat-web-research.ts";
import {providerRateScope,retryAfterSeconds} from "../core/chat-profiles.ts";
type RateScope="account"|"model"|"unknown";
type RejectionOptions={paid:boolean;model:string;noteRateLimit:(model:string,wait:string|undefined,scope:RateScope)=>void};
/** Handles rejected upstream responses without forwarding provider error bodies. Billing remains with the caller. */
export async function providerRejection(response:Response,options:RejectionOptions):Promise<{body:{error:string};status:number;headers:Record<string,string>}>{
 const headers:Record<string,string>={"Cache-Control":"no-store"};
 if(response.status===429){
  const wait=retryAfterSeconds(response.headers.get("retry-after"));
  const raw=await boundedText(new Response(response.body,{status:200}),32768).catch(()=>"");
  let scope:RateScope="unknown";
  try{scope=providerRateScope(JSON.parse(raw))}catch{}
  if(!options.paid)options.noteRateLimit(options.model,wait,scope);
  const detail=scope==="account"?"OpenRouter hesabının ortak kullanım kotasına ulaşıldı.":scope==="model"?"Seçili model sağlayıcısı geçici olarak yoğun.":"AI sağlayıcısının kullanım sınırına ulaşıldı; sınırın kapsamı doğrulanamadı.";
  if(wait)headers["Retry-After"]=wait;
  return {body:{error:detail+(wait?" "+wait+" saniye sonra tekrar dene.":" Daha sonra tekrar dene.")+(!options.paid?" Auto ücretli modele geçmez.":"")},status:429,headers};
 }
 await response.body?.cancel().catch(()=>{});
 const error=response.status===401?"AI sağlayıcısına bağlanılamadı.":response.status===402?"AI sağlayıcısının hesap bakiyesi veya kullanım sınırı nedeniyle istek tamamlanamadı.":`AI sağlayıcı hatası (${response.status}).`;
 return {body:{error},status:502,headers};
}
