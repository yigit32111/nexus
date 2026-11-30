import {boundedText} from "./chat-web-research.ts";
/** Shared, process-local circuit breaker for the one configured embedding model/key.
 * Never changes keys or models to evade an account quota.
 */
export const embeddingRouting={allow_fallbacks:true,max_price:{prompt:0,completion:0,request:0,image:0}} as const;
const knownSources=["openrouter_free_tier_per_minute","openrouter_free_tier_per_day","upstream_provider_shared_pool","openrouter_key_limit","openrouter_credits"] as const;
export type LimitSource=typeof knownSources[number]|"unknown";
export type EmbeddingLimit={limitSource:LimitSource;retryAfter:number};
const maximum=86400;
function secondsUntil(value:string|null,now:number):number|null{
 if(!value)return null;
 if(/^\d+$/.test(value)){const n=Number(value);return Number.isSafeInteger(n)?Math.max(1,Math.min(maximum,n)):null;}
 const date=Date.parse(value);return Number.isFinite(date)&&date>now?Math.max(1,Math.min(maximum,Math.ceil((date-now)/1000))):null;
}
export async function readEmbeddingLimit(response:Response,now=Date.now()):Promise<EmbeddingLimit>{
 let limitSource:LimitSource="unknown";
 const retry=secondsUntil(response.headers.get("retry-after"),now);
 const rawReset=response.headers.get("x-ratelimit-reset");
 const reset=rawReset&&/^\d{13}$/.test(rawReset)?secondsUntil(new Date(Number(rawReset)).toUTCString(),now):null;
 try{
  const data=JSON.parse(await boundedText(response,16384,response.status===429));
  const value=data?.error?.metadata?.limit_source;
  if(knownSources.some(s=>s===value))limitSource=value;
 }catch{/* Never expose provider body or arbitrary messages. */}
 const fallback=limitSource==="openrouter_free_tier_per_day"?86400:60;
 return {limitSource,retryAfter:Math.max(retry??0,reset??0,(!retry&&!reset)?fallback:1)};
}
export class EmbeddingRateGate{
 private until=0;
 private source:LimitSource="unknown";
 current(now=Date.now()):EmbeddingLimit|null{
  return this.until>now?{limitSource:this.source,retryAfter:Math.max(1,Math.ceil((this.until-now)/1000))}:null;
 }
 block(limit:EmbeddingLimit,now=Date.now()){
  const until=now+1000*Math.max(1,Math.min(maximum,limit.retryAfter));
  if(until>=this.until){this.until=until;this.source=limit.limitSource;}
 }
}
const runtime=globalThis as typeof globalThis&{__nexusEmbeddingRateGateV1?:EmbeddingRateGate};
export const sharedEmbeddingRateGate=runtime.__nexusEmbeddingRateGateV1??=new EmbeddingRateGate();
